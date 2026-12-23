package address

import (
"encoding/binary"
"errors"
"strings"
)

// Parse parses a Stellar address string into an Address struct.
func Parse(input string) (*Address, error) {
kind, err := Detect(input)
if err != nil {
var code ErrorCode = ErrUnknownPrefix

switch {
case errors.Is(err, ErrInvalidChecksumError):
code = ErrInvalidChecksum
case errors.Is(err, ErrInvalidBase32Error):
code = ErrInvalidBase32
case errors.Is(err, ErrInvalidLengthError):
code = ErrInvalidLength
}

return nil, RoutingError{
Code:    code,
Input:   input,
Message: err.Error(),
}
}

raw := strings.ToUpper(input)
addr := &Address{
Kind: kind,
Raw:  raw,
}
if raw != input {
addr.Warnings = append(addr.Warnings, Warning{
Code:     WarnNonCanonicalAddress,
Severity: SeverityWarn,
Message:  "Address normalized to uppercase",
Normalization: &Normalization{
Original:   input,
Normalized: raw,
},
})
}

if kind == KindM {
versionByte, payload, err := DecodeStrKey(raw)
if err != nil {
return nil, err
}
if versionByte != VersionByteM {
return nil, ErrUnknownPrefixError
}
if len(payload) != 40 {
return nil, ErrInvalidLengthError
}
pubkey := payload[:32]
id := binary.BigEndian.Uint64(payload[32:40])
baseG, err := EncodeStrKey(VersionByteG, pubkey)
if err != nil {
return nil, err
}
addr.BaseG = baseG
addr.MuxedID = id
}

return addr, nil
}

// ParseStellarAddressResult is the non-panicking, non-erroring form of Parse.
// Exactly one of Address (when Valid) or Error (when !Valid) is set.
type ParseStellarAddressResult struct {
	Valid   bool
	Address *Address
	Error   *RoutingError
}

// ParseStellarAddress wraps Parse and reports failures as a value instead of
// an error, for callers (such as SEP-0007 URI extraction) that never throw.
func ParseStellarAddress(input string) ParseStellarAddressResult {
	addr, err := Parse(input)
	if err != nil {
		var re RoutingError
		if !errors.As(err, &re) {
			re = RoutingError{Code: ErrUnknownPrefix, Input: input, Message: err.Error()}
		}
		return ParseStellarAddressResult{Valid: false, Error: &re}
	}
	return ParseStellarAddressResult{Valid: true, Address: addr}
}
