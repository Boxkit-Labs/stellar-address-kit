package routing

import (
  "math/big"
  "strings"
 
  "github.com/Boxkit-Labs/stellar-address-kit/packages/core-go/address"
  "github.com/Boxkit-Labs/stellar-address-kit/packages/core-go/muxed"
)

type RoutingSource string
const (
  RoutingSourceMuxed RoutingSource = "muxed"
  RoutingSourceMemo RoutingSource = "memo"
  RoutingSourceNone RoutingSource = "none"
)
type WarningSeverity string
const (
  SeverityInfo WarningSeverity = "info"
  SeverityWarn WarningSeverity = "warn"
  SeverityError WarningSeverity = "error"
)
type RoutingWarning struct {
  Code string `json:"code"`
  Severity WarningSeverity `json:"severity"`
  Message string `json:"message"`
  Context map[string]string `json:"context,omitempty"`
  Normalization *Normalization `json:"normalization,omitempty"`
}
type Normalization struct {
  Original string `json:"original"`
  Normalized string `json:"normalized"`
}
type RoutingInput struct {
  Destination string
  MemoType string
  MemoValue string
  AllowHashRouting bool
  MinSeverityLevel WarningSeverity
}
type RoutingResult struct {
  DestinationBaseAccount *string `json:"destinationBaseAccount"`
  RoutingID *string `json:"routingId"`
  RoutingSource RoutingSource `json:"routingSource"`
  Warnings []RoutingWarning `json:"warnings"`
  DestinationError *RoutingWarning `json:"destinationError,omitempty"`
}

func hiddenRune(r rune) bool {
  return r <= 0x1f || (r >= 0x7f && r <= 0x9f) || r == 0x00ad || r == 0x034f ||
    r == 0x061c || (r >= 0x115f && r <= 0x1160) || (r >= 0x17b4 && r <= 0x17b5) ||
    (r >= 0x180b && r <= 0x180f) || (r >= 0x200b && r <= 0x200f) ||
    (r >= 0x202a && r <= 0x202e) || (r >= 0x2060 && r <= 0x206f) ||
    (r >= 0xfe00 && r <= 0xfe0f) || r == 0xfeff || (r >= 0xfff0 && r <= 0xfff8)
}
func sanitizeDestination(s string) (string, bool) {
  var b strings.Builder
  changed := false
  for _, r := range s {
    if hiddenRune(r) { changed = true; continue }
    b.WriteRune(r)
  }
  trimmed := strings.TrimSpace(b.String())
  if trimmed != b.String() { changed = true }
  return trimmed, changed
}
func severityRank(s WarningSeverity) int {
  switch s { case SeverityError: return 2; case SeverityWarn: return 1; default: return 0 }
}
func stringPtr(s string) *string { return &s }
func isHexString(s string) bool {
  if len(s) != 64 { return false }
  for _, r := range s {
    if !((r >= '0' && r <= '9') || (r >= 'a' && r <= 'f') || (r >= 'A' && r <= 'F')) { return false }
  }
  return true
}

// ExtractRouting resolves a destination and its memo into canonical routing data.
// It deliberately returns structured errors in Warnings and never panics on input.
func ExtractRouting(input RoutingInput) RoutingResult {
  warnings := make([]RoutingWarning, 0)
  cleaned, sanitized := sanitizeDestination(input.Destination)
  if sanitized { warnings = append(warnings, RoutingWarning{Code:"SANITIZED_HIDDEN_CHARS", Severity:SeverityInfo, Message:"Destination was sanitized by removing hidden characters and surrounding whitespace."}) }
  canonical := strings.ToUpper(cleaned)
  if canonical != cleaned { warnings = append(warnings, RoutingWarning{Code:"NON_CANONICAL_ADDRESS", Severity:SeverityWarn, Message:"Address normalized to uppercase", Normalization:&Normalization{Original:cleaned, Normalized:canonical}}) }

  var base, id *string
  var destinationError *RoutingWarning
  source := RoutingSourceNone
  kind, err := address.Detect(canonical)
  if err != nil {
    warning := RoutingWarning{Code:"INVALID_STRKEY", Severity:SeverityError, Message:"Destination is not a valid Stellar address."}
    destinationError = &warning
    warnings = append(warnings, warning)
  } else {
    switch kind {
    case address.KindC:
      warning := RoutingWarning{Code:"INVALID_DESTINATION", Severity:SeverityError, Message:"C address is not a valid destination", Context:map[string]string{"destinationKind":"C"}}
      destinationError = &warning
      warnings = append(warnings, warning)
    case address.KindG:
      base = stringPtr(canonical)
    case address.KindM:
      g, muxedID, decodeErr := muxed.DecodeMuxed(canonical)
      if decodeErr != nil {
        warning := RoutingWarning{Code:"INVALID_STRKEY", Severity:SeverityError, Message:"Destination is not a valid Stellar address."}
        destinationError = &warning
        warnings = append(warnings, warning)
      } else {
        base = stringPtr(g)
        id = stringPtr(new(big.Int).SetUint64(muxedID).String())
        source = RoutingSourceMuxed
        if input.MemoType != "" && input.MemoType != "none" {
          warnings = append(warnings, RoutingWarning{Code:"MEMO_IGNORED_FOR_MUXED", Severity:SeverityInfo, Message:"Memo was ignored because the M-address already contains a routing ID."})
        }
      }
    }
  }

  if base != nil && source != RoutingSourceMuxed {
    memoType := input.MemoType
    if memoType == "" { memoType = "none" }
    switch memoType {
    case "none":
    case "id", "text":
      normalized := NormalizeMemoTextID(input.MemoValue).Normalized
      if normalized != "" {
        id = stringPtr(normalized); source = RoutingSourceMemo
        if normalized != input.MemoValue {
          warnings = append(warnings, RoutingWarning{Code:"NON_CANONICAL_ROUTING_ID", Severity:SeverityWarn, Message:"Memo routing ID had leading zeros. Normalized to canonical decimal.", Normalization:&Normalization{Original:input.MemoValue, Normalized:normalized}})
        }
      } else if memoType == "id" {
        warnings = append(warnings, RoutingWarning{Code:"MEMO_ID_INVALID_FORMAT", Severity:SeverityWarn, Message:"MEMO_ID must be an unsigned 64-bit integer."})
      } else if input.MemoValue != "" {
        warnings = append(warnings, RoutingWarning{Code:"MEMO_TEXT_UNROUTABLE", Severity:SeverityInfo, Message:"MEMO_TEXT is not a numeric routing ID and was not used for routing."})
      }
    case "hash", "return":
      if input.AllowHashRouting {
        if isHexString(input.MemoValue) {
          if _, ok := new(big.Int).SetString(input.MemoValue, 16); ok {
            id = stringPtr(strings.ToLower(input.MemoValue)); source = RoutingSourceMemo
            break
          }
        }
        warnings = append(warnings, RoutingWarning{Code:"MEMO_TEXT_UNROUTABLE", Severity:SeverityWarn, Message:"Memo type "+memoType+" must be a 32-byte hexadecimal value."})
      } else {
        warnings = append(warnings, RoutingWarning{Code:"UNSUPPORTED_MEMO_TYPE", Severity:SeverityWarn, Message:"Memo type "+memoType+" is not supported for routing.", Context:map[string]string{"memoType":memoType}})
      }
    default:
      warnings = append(warnings, RoutingWarning{Code:"UNSUPPORTED_MEMO_TYPE", Severity:SeverityWarn, Message:"Unrecognized memo type: "+memoType, Context:map[string]string{"memoType":"unknown"}})
    }
  }

  level := input.MinSeverityLevel
  if level == "" { level = SeverityInfo }
  filtered := warnings[:0]
  for _, w := range warnings { if severityRank(w.Severity) >= severityRank(level) { filtered = append(filtered, w) } }
  return RoutingResult{DestinationBaseAccount:base, RoutingID:id, RoutingSource:source, Warnings:filtered, DestinationError:destinationError}
}

