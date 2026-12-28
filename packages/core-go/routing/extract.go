package routing

import (
	"fmt"
	"regexp"
	"strings"

	"github.com/Boxkit-Labs/stellar-address-kit/packages/core-go/address"
	"github.com/Boxkit-Labs/stellar-address-kit/packages/core-go/muxed"
)

type RoutingSource string

type SeverityLevel string

const (
	RoutingSourceMuxed RoutingSource = "muxed"
	RoutingSourceMemo  RoutingSource = "memo"
	RoutingSourceNone  RoutingSource = "none"

	SeverityInfo  SeverityLevel = "info"
	SeverityWarn  SeverityLevel = "warn"
	SeverityError SeverityLevel = "error"
)

type RoutingWarning struct {
	Code          string            `json:"code"`
	Severity      SeverityLevel     `json:"severity"`
	Message       string            `json:"message"`
	Context       map[string]string `json:"context,omitempty"`
	Normalization *struct {
		Original   string `json:"original"`
		Normalized string `json:"normalized"`
	} `json:"normalization,omitempty"`
}

type RoutingInput struct {
	Destination      string
	Address          string
	MemoType         string
	MemoValue        string
	AllowHashRouting bool
	MinSeverityLevel SeverityLevel
}

type RoutingResult struct {
	DestinationBaseAccount *string          `json:"destinationBaseAccount"`
	RoutingID              *string          `json:"routingId"`
	RoutingSource          RoutingSource    `json:"routingSource"`
	Warnings               []RoutingWarning `json:"warnings"`
}

var hiddenCharRE = regexp.MustCompile(`[\s\x00-\x1F\x7F-\x9F\x{00AD}\x{034F}\x{061C}\x{115F}\x{1160}\x{17B4}\x{17B5}\x{180B}-\x{180F}\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2060}-\x{206F}\x{2066}-\x{2069}\x{3164}\x{FE00}-\x{FE0F}\x{FEFF}\x{FFA0}\x{FFF0}-\x{FFF8}]`)

func severityRank(s SeverityLevel) int {
	switch s {
	case SeverityWarn:
		return 1
	case SeverityError:
		return 2
	default:
		return 0
	}
}

func filterWarnings(warnings []RoutingWarning, min SeverityLevel) []RoutingWarning {
	if min == "" {
		min = SeverityInfo
	}
	rank := severityRank(min)
	out := make([]RoutingWarning, 0, len(warnings))
	for _, w := range warnings {
		if severityRank(w.Severity) >= rank {
			out = append(out, w)
		}
	}
	return out
}

func ptr(s string) *string { return &s }

func normalizeNumericID(raw string, warnings *[]RoutingWarning) (string, bool) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" || !isAllDigits(trimmed) {
		return "", false
	}
	normalized := strings.TrimLeft(trimmed, "0")
	if normalized == "" {
		normalized = "0"
	}
	if !fitsUint64(normalized) {
		return "", false
	}
	if normalized != trimmed {
		*warnings = append(*warnings, RoutingWarning{
			Code:     "NON_CANONICAL_ROUTING_ID",
			Severity: SeverityWarn,
			Message:  "Memo routing ID had leading zeros. Normalized to canonical decimal.",
			Normalization: &struct {
				Original   string `json:"original"`
				Normalized string `json:"normalized"`
			}{Original: trimmed, Normalized: normalized},
		})
	}
	return normalized, true
}

func isHex32(s string) bool {
	if len(s) != 64 {
		return false
	}
	for i := 0; i < len(s); i++ {
		c := s[i]
		if !((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F')) {
			return false
		}
	}
	return true
}

func ExtractRouting(input RoutingInput) RoutingResult {
	warnings := []RoutingWarning{}
	rawDestination := input.Destination
	if rawDestination == "" {
		rawDestination = input.Address
	}
	sanitized := hiddenCharRE.ReplaceAllString(rawDestination, "")
	sanitized = strings.TrimSpace(sanitized)
	if sanitized != rawDestination {
		warnings = append(warnings, RoutingWarning{
			Code:     "SANITIZED_HIDDEN_CHARS",
			Severity: SeverityInfo,
			Message:  "Destination was sanitized by removing hidden characters and surrounding whitespace.",
		})
	}
	dest := strings.ToUpper(sanitized)
	result := func(base *string, routingID *string, source RoutingSource, extra ...RoutingWarning) RoutingResult {
		all := append([]RoutingWarning{}, warnings...)
		all = append(all, extra...)
		return RoutingResult{DestinationBaseAccount: base, RoutingID: routingID, RoutingSource: source, Warnings: filterWarnings(all, input.MinSeverityLevel)}
	}

	if dest == "" {
		return result(nil, nil, RoutingSourceNone, RoutingWarning{Code: "INVALID_DESTINATION", Severity: SeverityError, Message: "Destination is required"})
	}
	if strings.HasPrefix(dest, "C") {
		return result(nil, nil, RoutingSourceNone, RoutingWarning{Code: "INVALID_DESTINATION", Severity: SeverityError, Message: "C address is not a valid destination", Context: map[string]string{"destinationKind": "C"}})
	}
	if dest != sanitized {
		warnings = append(warnings, RoutingWarning{Code: "NON_CANONICAL_ADDRESS", Severity: SeverityWarn, Message: "Address normalized to uppercase", Normalization: &struct {
			Original   string `json:"original"`
			Normalized string `json:"normalized"`
		}{Original: sanitized, Normalized: dest}})
	}

	var base *string
	var routingID *string
	source := RoutingSourceNone

	switch {
	case strings.HasPrefix(dest, "M"):
		baseG, id, err := muxed.DecodeMuxed(dest)
		if err != nil {
			return result(nil, nil, RoutingSourceNone, RoutingWarning{Code: "INVALID_DESTINATION", Severity: SeverityError, Message: "Invalid M address"})
		}
		base = ptr(baseG)
		rid := fmt.Sprintf("%d", id)
		routingID = &rid
		source = RoutingSourceMuxed
	case strings.HasPrefix(dest, "G"):
		if !address.Validate(dest, address.KindG) {
			return result(nil, nil, RoutingSourceNone, RoutingWarning{Code: "INVALID_DESTINATION", Severity: SeverityError, Message: "Invalid G address"})
		}
		base = ptr(dest)
	default:
		return result(nil, nil, RoutingSourceNone, RoutingWarning{Code: "INVALID_DESTINATION", Severity: SeverityError, Message: "Invalid destination address"})
	}

	if source == RoutingSourceMuxed {
		return result(base, routingID, source)
	}

	memoType := strings.ToLower(strings.TrimSpace(input.MemoType))
	if memoType == "" {
		memoType = "none"
	}
	memoValue := input.MemoValue
	if memoType == "none" || memoType == "memo_none" || strings.TrimSpace(memoValue) == "" {
		return result(base, nil, RoutingSourceNone)
	}
	switch memoType {
	case "id", "memo_id":
		norm, ok := normalizeNumericID(memoValue, &warnings)
		if !ok {
			return result(base, nil, RoutingSourceNone, RoutingWarning{Code: "INVALID_MEMO", Severity: SeverityError, Message: "MEMO_ID must be a canonical uint64 decimal string"})
		}
		return result(base, &norm, RoutingSourceMemo)
	case "text", "memo_text":
		norm, ok := normalizeNumericID(memoValue, &warnings)
		if !ok {
			return result(base, nil, RoutingSourceNone, RoutingWarning{Code: "MEMO_TEXT_UNROUTABLE", Severity: SeverityWarn, Message: "MEMO_TEXT is not a numeric routing ID"})
		}
		return result(base, &norm, RoutingSourceMemo)
	case "hash", "memo_hash", "return", "memo_return":
		short := strings.TrimPrefix(memoType, "memo_")
		if !input.AllowHashRouting {
			return result(base, nil, RoutingSourceNone, RoutingWarning{Code: "UNSUPPORTED_MEMO_TYPE", Severity: SeverityWarn, Message: fmt.Sprintf("Memo type %s is not supported for routing.", short), Context: map[string]string{"memoType": short}})
		}
		trimmed := strings.TrimSpace(memoValue)
		if !isHex32(trimmed) {
			return result(base, nil, RoutingSourceNone, RoutingWarning{Code: "MEMO_TEXT_UNROUTABLE", Severity: SeverityWarn, Message: fmt.Sprintf("MEMO_%s must be a 32-byte hex string when hash routing is enabled", strings.ToUpper(short))})
		}
		norm := strings.ToLower(trimmed)
		return result(base, &norm, RoutingSourceMemo)
	default:
		return result(base, nil, RoutingSourceNone, RoutingWarning{Code: "UNSUPPORTED_MEMO_TYPE", Severity: SeverityWarn, Message: "Unrecognized memo type: " + memoType, Context: map[string]string{"memoType": "unknown"}})
	}
}
