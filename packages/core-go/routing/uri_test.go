package routing

import (
	"encoding/base64"
	"encoding/hex"
	"strings"
	"testing"
)

const testDestG = "GAYCUYT553C5LHVE2XPW5GMEJT4BXGM7AHMJWLAPZP53KJO7EIQADRSI"

func TestExtractRoutingFromURI_ValidPay(t *testing.T) {
	uri := "web+stellar:pay?destination=" + testDestG + "&amount=10.5&asset_code=USDC&asset_issuer=GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN&memo=hello&memo_type=MEMO_TEXT"
	res := ExtractRoutingFromURI(uri)
	if !res.OK || res.Value == nil { t.Fatalf("expected ok result, got %+v", res) }
	if res.Value.Destination != testDestG { t.Fatalf("destination mismatch: %s", res.Value.Destination) }
	if res.Value.Amount != "10.5" || res.Value.AssetCode != "USDC" { t.Fatalf("unexpected amount/asset: %+v", res.Value) }
	if res.Value.Memo != "hello" || res.Value.MemoType != "MEMO_TEXT" { t.Fatalf("unexpected memo: %+v", res.Value) }
}

func TestExtractRoutingFromURI_PercentDecoding(t *testing.T) {
	res := ExtractRoutingFromURI("web+stellar:pay?destination=" + testDestG + "&memo=hello%20world&memo_type=MEMO_TEXT")
	if !res.OK || res.Value == nil || res.Value.Memo != "hello world" { t.Fatalf("expected decoded memo, got %+v", res) }
}

func TestExtractRoutingFromURI_MemoHashBase64ToHex(t *testing.T) {
	b := make([]byte, 32)
	for i := range b { b[i] = byte(i) }
	b64 := base64.StdEncoding.EncodeToString(b)
	res := ExtractRoutingFromURI("web+stellar:pay?destination=" + testDestG + "&memo_type=MEMO_HASH&memo=" + urlQueryEscape(b64))
	if !res.OK || res.Value == nil { t.Fatalf("expected ok, got %+v", res) }
	want := hex.EncodeToString(b)
	if res.Value.Memo != want { t.Fatalf("memo hash mismatch: got %s want %s", res.Value.Memo, want) }
}

func TestExtractRoutingFromURI_MemoReturnBase64ToHex(t *testing.T) {
	b := bytesRepeat(0xAB, 32)
	b64 := base64.StdEncoding.EncodeToString(b)
	res := ExtractRoutingFromURI("web+stellar:pay?destination=" + testDestG + "&memo_type=MEMO_RETURN&memo=" + urlQueryEscape(b64))
	if !res.OK || res.Value == nil { t.Fatalf("expected ok, got %+v", res) }
	if res.Value.Memo != hex.EncodeToString(b) { t.Fatalf("memo mismatch: %s", res.Value.Memo) }
}

func TestExtractRoutingFromURI_MemoHashHexPassthrough(t *testing.T) {
	h := strings.Repeat("11", 32)
	res := ExtractRoutingFromURI("web+stellar:pay?destination=" + testDestG + "&memo_type=MEMO_HASH&memo=" + h)
	if !res.OK || res.Value == nil || res.Value.Memo != h { t.Fatalf("expected hex passthrough, got %+v", res) }
}

func TestExtractRoutingFromURI_InvalidMemoHashEncoding(t *testing.T) {
	res := ExtractRoutingFromURI("web+stellar:pay?destination=" + testDestG + "&memo_type=MEMO_HASH&memo=not-base64!!")
	if res.OK || res.Error == nil || res.Error.Code != URIInvalidEncoding { t.Fatalf("expected INVALID_ENCODING, got %+v", res) }
}

func TestExtractRoutingFromURI_UnsupportedOperation(t *testing.T) {
	res := ExtractRoutingFromURI("web+stellar:tx?xdr=AAAA")
	if res.OK || res.Error == nil || res.Error.Code != URIUnsupportedOperation { t.Fatalf("expected UNSUPPORTED_OPERATION, got %+v", res) }
}

func TestExtractRoutingFromURI_InvalidScheme(t *testing.T) {
	res := ExtractRoutingFromURI("https://example.com/pay?destination=x")
	if res.OK || res.Error == nil || res.Error.Code != URIInvalidURI { t.Fatalf("expected INVALID_URI, got %+v", res) }
}

func TestExtractRoutingFromURI_MissingDestination(t *testing.T) {
	res := ExtractRoutingFromURI("web+stellar:pay?amount=10")
	if res.OK || res.Error == nil || res.Error.Code != URIMissingDestination { t.Fatalf("expected MISSING_DESTINATION, got %+v", res) }
}

func TestExtractRoutingFromURI_InvalidPercentEncoding(t *testing.T) {
	res := ExtractRoutingFromURI("web+stellar:pay?destination=" + testDestG + "&memo=%E0%A4%A")
	if res.OK || res.Error == nil || res.Error.Code != URIInvalidEncoding { t.Fatalf("expected INVALID_ENCODING, got %+v", res) }
}

func TestExtractRoutingFromURI_InvalidDestination(t *testing.T) {
	res := ExtractRoutingFromURI("web+stellar:pay?destination=NOT_AN_ADDRESS")
	if res.OK || res.Error == nil || res.Error.Code != URIInvalidURI { t.Fatalf("expected INVALID_URI, got %+v", res) }
}

func urlQueryEscape(s string) string { r := strings.NewReplacer("+", "%2B", "/", "%2F", "=", "%3D"); return r.Replace(s) }
func bytesRepeat(b byte, n int) []byte { out := make([]byte, n); for i := range out { out[i]=b }; return out }
