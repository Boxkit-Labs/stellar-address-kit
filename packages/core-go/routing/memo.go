package routing

import (
	"strings"
)

// uint64MaxStr is the decimal string representation of math.MaxUint64.
const uint64MaxStr = "18446744073709551615"

type NormalizeResult struct {
	Normalized string
}

// isAllDigits reports whether s is non-empty and contains only ASCII decimal digits.
// This is used instead of a compiled regexp to avoid heap allocations on the hot path.
func isAllDigits(s string) bool {
	if len(s) == 0 {
		return false
	}
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return false
		}
	}
	return true
}

// fitsUint64 reports whether a canonical (no leading zeros) decimal string is within
// the uint64 range. Uses lexicographic comparison to avoid big.Int allocation.
func fitsUint64(s string) bool {
	if len(s) < len(uint64MaxStr) {
		return true
	}
	if len(s) > len(uint64MaxStr) {
		return false
	}
	return s <= uint64MaxStr
}

func NormalizeMemoTextID(s string) NormalizeResult {
	if s == "" || !isAllDigits(s) {
		return NormalizeResult{}
	}

	// Strip leading zeros; strings.TrimLeft returns a sub-slice (no allocation).
	normalized := strings.TrimLeft(s, "0")
	if normalized == "" {
		normalized = "0"
	}

	if !fitsUint64(normalized) {
		return NormalizeResult{}
	}

	return NormalizeResult{
		Normalized: normalized,
	}
}
