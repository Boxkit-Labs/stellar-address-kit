import 'detect.dart';
import 'codes.dart';

final RegExp _base32Chars = RegExp(r'^[A-Z2-7]+$');

int _expectedLength(String prefix) => prefix == 'M' ? 69 : 56;

/// Parses a [String] into a [ParseResult].
///
/// Validation order: seed-key and federation rejection, then prefix, length
/// and Base32 structure, and finally the checksum. This ensures each failure
/// mode is reported with its specific error code instead of being
/// misclassified as a generic checksum failure.
///
/// This function never throws. Invalid inputs are returned with `kind == null`
/// and a structured [AddressError].
ParseResult parse(String input) {
  final up = input.toUpperCase();

  if (up.startsWith('S')) {
    return _invalid(
      input,
      ErrorCode.rejectedSeedKey,
      'Seed keys are not valid addresses',
    );
  }

  if (up.contains('*')) {
    return _invalid(
      input,
      ErrorCode.federationAddressNotSupported,
      'Federation addresses are not supported',
    );
  }

  if (up.isEmpty) {
    return _invalid(input, ErrorCode.unknownPrefix, 'Invalid address');
  }

  final prefix = up[0];
  if (prefix != 'G' && prefix != 'M' && prefix != 'C') {
    return _invalid(input, ErrorCode.unknownPrefix, 'Invalid address');
  }

  final expectedLength = _expectedLength(prefix);
  if (up.length != expectedLength) {
    return _invalid(
      input,
      ErrorCode.invalidLength,
      'Invalid address length: expected $expectedLength for $prefix addresses, got ${up.length}',
    );
  }

  if (!_base32Chars.hasMatch(up)) {
    return _invalid(
      input,
      ErrorCode.invalidBase32,
      'Address contains invalid Base32 characters',
    );
  }

  final kind = detect(up);
  if (kind == null) {
    return _invalid(
      input,
      ErrorCode.invalidChecksum,
      'Invalid address checksum',
    );
  }

  final warnings = <Warning>[];
  if (input != up) {
    warnings.add(
      Warning(
        code: WarningCode.nonCanonicalAddress,
        severity: 'warn',
        message: 'Address normalized to uppercase',
        normalization: Normalization(
          original: input,
          normalized: up,
        ),
      ),
    );
  }

  return ParseResult(
    kind: kind,
    address: up,
    warnings: warnings,
  );
}

ParseResult _invalid(String input, String code, String message) {
  return ParseResult(
    kind: null,
    address: input,
    warnings: [],
    error: AddressError(
      code: code,
      input: input,
      message: message,
    ),
  );
}
