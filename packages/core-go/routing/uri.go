package routing

import (
	"encoding/base64"
	"encoding/hex"
	"net/url"
	"strings"

	"github.com/Boxkit-Labs/stellar-address-kit/packages/core-go/address"
)

type URIRoutingErrorCode string

const (
	URIInvalidURI           URIRoutingErrorCode = "INVALID_URI"
	URIUnsupportedOperation URIRoutingErrorCode = "UNSUPPORTED_OPERATION"
	URIMissingDestination   URIRoutingErrorCode = "MISSING_DESTINATION"
	URIInvalidEncoding      URIRoutingErrorCode = "INVALID_ENCODING"
)

type URIRoutingError struct {
	Code    URIRoutingErrorCode `json:"code"`
	Message string              `json:"message"`
}

type URIRoutingValue struct {
	Destination string `json:"destination"`
	Memo        string `json:"memo,omitempty"`
	MemoType    string `json:"memo_type,omitempty"`
	Amount      string `json:"amount,omitempty"`
	AssetCode   string `json:"asset_code,omitempty"`
	AssetIssuer string `json:"asset_issuer,omitempty"`
}

type URIRoutingResult struct {
	OK    bool             `json:"ok"`
	Value *URIRoutingValue `json:"value,omitempty"`
	Error *URIRoutingError `json:"error,omitempty"`
}

func uriErr(code URIRoutingErrorCode, message string) URIRoutingResult {
	return URIRoutingResult{OK: false, Error: &URIRoutingError{Code: code, Message: message}}
}

func isHex32Bytes(s string) bool {
	if len(s) != 64 { return false }
	_, err := hex.DecodeString(s)
	return err == nil
}

func decodeBase64Memo(s string) ([]byte, bool) {
	normalized := strings.TrimSpace(s)
	normalized = strings.ReplaceAll(normalized, "-", "+")
	normalized = strings.ReplaceAll(normalized, "_", "/")
	if m := len(normalized) % 4; m != 0 {
		if m == 1 { return nil, false }
		normalized += strings.Repeat("=", 4-m)
	}
	b, err := base64.StdEncoding.DecodeString(normalized)
	if err != nil {
		b2, err2 := base64.RawStdEncoding.DecodeString(strings.TrimSpace(s))
		if err2 != nil { return nil, false }
		b = b2
	}
	return b, true
}

func normalizeMemoValue(memoType, memo string, hasMemoType, hasMemo bool) (string, *URIRoutingError) {
	if !hasMemo { return "", nil }
	if !hasMemoType { return memo, nil }
	t := strings.ToUpper(strings.TrimSpace(memoType))
	if t != "MEMO_HASH" && t != "MEMO_RETURN" { return memo, nil }
	trimmed := strings.TrimSpace(memo)
	if isHex32Bytes(trimmed) { return strings.ToLower(trimmed), nil }
	b, ok := decodeBase64Memo(trimmed)
	if !ok || len(b) != 32 {
		return "", &URIRoutingError{Code: URIInvalidEncoding, Message: "MEMO_HASH/MEMO_RETURN must be 32 bytes encoded as hex or base64."}
	}
	return hex.EncodeToString(b), nil
}

// ExtractRoutingFromURI parses a SEP-0007 web+stellar:pay URI without throwing.
func ExtractRoutingFromURI(raw string) URIRoutingResult {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" { return uriErr(URIInvalidURI, "URI must be a non-empty string.") }
	lower := strings.ToLower(trimmed)
	if !strings.HasPrefix(lower, "web+stellar:") { return uriErr(URIInvalidURI, "URI must use the web+stellar: scheme.") }
	rest := trimmed[len("web+stellar:"):]
	opAndMaybeQuery := rest
	query := ""
	if idx := strings.Index(rest, "?"); idx >= 0 { opAndMaybeQuery = rest[:idx]; query = rest[idx+1:] }
	operation := strings.TrimLeft(opAndMaybeQuery, "/")
	if operation == "" { return uriErr(URIInvalidURI, "Missing web+stellar operation.") }
	if !strings.EqualFold(operation, "pay") {
		return uriErr(URIUnsupportedOperation, "Unsupported web+stellar operation '"+operation+"'. Only 'pay' is supported.")
	}
	values, err := url.ParseQuery(query)
	if err != nil { return uriErr(URIInvalidEncoding, "URI contains invalid percent-encoding.") }
	for _, part := range strings.Split(query, "&") {
		if part == "" { continue }
		kv := strings.SplitN(part, "=", 2)
		for _, s := range kv {
			if _, e := url.QueryUnescape(s); e != nil { return uriErr(URIInvalidEncoding, "URI contains invalid percent-encoding.") }
		}
	}
	get := func(key string) (string, bool) {
		v, ok := values[key]
		if !ok || len(v) == 0 { return "", false }
		return v[0], true
	}
	destination, hasDest := get("destination")
	if !hasDest || strings.TrimSpace(destination) == "" { return uriErr(URIMissingDestination, "Missing required 'destination' parameter.") }
	parsed := address.ParseStellarAddress(destination)
	if !parsed.Valid { return uriErr(URIInvalidURI, "Invalid destination address: "+string(parsed.Error.Code)+".") }
	memoType, hasMemoType := get("memo_type")
	memo, hasMemo := get("memo")
	normalizedMemo, memoErr := normalizeMemoValue(memoType, memo, hasMemoType, hasMemo)
	if memoErr != nil { return URIRoutingResult{OK: false, Error: memoErr} }
	out := &URIRoutingValue{Destination: destination}
	if hasMemo { out.Memo = normalizedMemo }
	if hasMemoType { out.MemoType = memoType }
	if v, ok := get("amount"); ok { out.Amount = v }
	if v, ok := get("asset_code"); ok { out.AssetCode = v }
	if v, ok := get("asset_issuer"); ok { out.AssetIssuer = v }
	return URIRoutingResult{OK: true, Value: out}
}
