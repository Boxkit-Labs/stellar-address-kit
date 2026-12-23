package address

import (
	"encoding/binary"
	"errors"
	"fmt"
	"strings"
)

// Parse parses a Stellar address string into an Address struct.
//
// Validation order: seed-key and federation rejection, then prefix, length
// and Base32 structure, and finally the checksum. This ensures each failure
// mode is reported with its specific error code instead of being
// misclassified as a generic checksum failure.
func Parse(input string) (*Address, error) {
	up := strings.ToUpper(input)

	if strings.HasPrefix(up, "S") {
		return nil, RoutingError{
			Code:    ErrRejectedSeedKey,
			Input:   input,
			Message: "Seed keys are not valid addresses",
		}
	}

	if strings.Contains(up, "*") {
		return nil, RoutingError{
			Code:    ErrFederationAddressNotSupported,
			Input:   input,
			Message: "Federation addresses are not supported",
		}
	}

	if len(up) == 0 {
		return nil, RoutingError{
			Code:    ErrUnknownPrefix,
			Input:   input,
			Message: "Invalid address",
		}
	}

	prefix := up[0]
	if prefix != 'G' && prefix != 'M' && prefix != 'C' {
		return nil, RoutingError{
			Code:    ErrUnknownPrefix,
			Input:   input,
			Message: "Invalid address",
		}
	}

	expectedLength := 56
	if prefix == 'M' {
		expectedLength = 69
	}
	if len(up) != expectedLength {
		return nil, RoutingError{
			Code:  ErrInvalidLength,
			Input: input,
			Message: fmt.Sprintf(
				"Invalid address length: expected %d for %c addresses, got %d",
				expectedLength, prefix, len(up),
			),
		}
	}

	for i := 0; i < len(up); i++ {
		c := up[i]
		if !((c >= 'A' && c <= 'Z') || (c >= '2' && c <= '7')) {
			return nil, RoutingError{
				Code:    ErrInvalidBase32,
				Input:   input,
				Message: "Address contains invalid Base32 characters",
			}
		}
	}

	versionByte, payload, err := DecodeStrKey(up)
	if err != nil {
		code := ErrInvalidChecksum
		message := "Invalid address checksum"
		switch {
		case errors.Is(err, ErrInvalidBase32Error):
			code = ErrInvalidBase32
			message = "Address contains invalid Base32 characters"
		case errors.Is(err, ErrInvalidLengthError):
			code = ErrInvalidLength
			message = "Invalid address length"
		}
		return nil, RoutingError{
			Code:    code,
			Input:   input,
			Message: message,
		}
	}

	var kind AddressKind
	var expectedVersion byte
	expectedPayloadLen := 32
	switch prefix {
	case 'G':
		kind = KindG
		expectedVersion = VersionByteG
	case 'M':
		kind = KindM
		expectedVersion = VersionByteM
		expectedPayloadLen = 40
	case 'C':
		kind = KindC
		expectedVersion = VersionByteC
	}
	if versionByte != expectedVersion || len(payload) != expectedPayloadLen {
		return nil, RoutingError{
			Code:    ErrInvalidChecksum,
			Input:   input,
			Message: "Invalid address checksum",
		}
	}

	raw := up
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
		pubkey := payload[:32]
		id := binary.BigEndian.Uint64(payload[32:40])
		baseG, err := EncodeStrKey(VersionByteG, pubkey)
		if err != nil {
			return nil, RoutingError{
				Code:    ErrInvalidChecksum,
				Input:   input,
				Message: err.Error(),
			}
		}
		addr.BaseG = baseG
		addr.MuxedID = id
	}

	return addr, nil
}
