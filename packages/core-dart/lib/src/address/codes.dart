/// The three types of Stellar addresses supported by the kit.
enum AddressKind {
  /// Classic 56-character Stellar account address starting with 'G'.
  g,

  /// Muxed account address starting with 'M', encoding a 'G' address and a 64-bit ID.
  m,

  /// Soroban smart-contract address starting with 'C'.
  c
}

/// Standard error codes returned when address parsing fails.
abstract final class ErrorCode {
  /// The CRC-16 checksum of the address is invalid.
  static const invalidChecksum = 'INVALID_CHECKSUM';

  /// The decoded length of the address does not match its prefix requirements.
  static const invalidLength = 'INVALID_LENGTH';

  /// The input string is not a valid Base32 encoded sequence.
  static const invalidBase32 = 'INVALID_BASE32';

  /// Seed keys (starting with 'S') are not accepted as payment destinations.
  static const rejectedSeedKey = 'REJECTED_SEED_KEY';

  /// Pre-authorized transaction hashes (starting with 'T') are not accepted.
  static const rejectedPreauth = 'REJECTED_PREAUTH';

  /// HashX identifiers (starting with 'X') are not accepted.
  static const rejectedHashX = 'REJECTED_HASH_X';

  /// Federation addresses (name*domain.com) are not supported by this kit.
  static const federationAddressNotSupported =
      'FEDERATION_ADDRESS_NOT_SUPPORTED';

  /// The address prefix is not one of 'G', 'M', or 'C'.
  static const unknownPrefix = 'UNKNOWN_PREFIX';
}

/// The result of parsing a raw Stellar address string.
class ParseResult {
  /// The detected [AddressKind], or null if parsing failed.
  final AddressKind? kind;

  /// The canonical address string (always uppercase).
  final String address;

  /// Details of the error if [kind] is null.
  final AddressError? error;

  ParseResult({
    this.kind,
    required this.address,
    this.error,
  });
}

/// Details of a terminal error encountered during address parsing.
class AddressError {
  /// The [ErrorCode] identifying the failure reason.
  final String code;

  /// The original input string that failed parsing.
  final String input;

  /// A human-readable error message.
  final String message;

  AddressError({
    required this.code,
    required this.input,
    required this.message,
  });
}
