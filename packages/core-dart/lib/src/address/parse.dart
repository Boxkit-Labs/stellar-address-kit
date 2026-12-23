import 'detect.dart';
import 'codes.dart';

/// Parses a [String] into a [ParseResult].
/// Normalizes the input to uppercase and returns any applicable warnings 
/// or errors if the format is unrecognized.
ParseResult parse(String input) {
  final kind = detect(input);
  if (kind == null) {
    return ParseResult(
      kind: null,
      address: input,
      warnings: [],
      error: AddressError(
        code: ErrorCode.unknownPrefix,
        input: input,
        message: 'Invalid address',
      ),
    );
  }

  final warnings = <Warning>[];
  if (input != input.toUpperCase()) {
    warnings.add(
      Warning(
        code: WarningCode.nonCanonicalAddress,
        severity: 'warn',
        message: 'Address normalized to uppercase',
        normalization: Normalization(
          original: input,
          normalized: input.toUpperCase(),
        ),
      ),
    );
  }

  return ParseResult(
    kind: kind,
    address: input.toUpperCase(),
    warnings: warnings,
  );
}

/// Non-throwing parse result used by callers that report failures as values.
class StellarAddressParseResult {
  /// Whether [input] parsed as a supported Stellar address.
  final bool valid;

  /// The parse result; its [ParseResult.error] is set when [valid] is false.
  final ParseResult result;

  StellarAddressParseResult._(this.valid, this.result);

  /// The parse error, or null when [valid] is true.
  AddressError? get error => result.error;
}

/// Parses [input] and reports whether it is a valid Stellar address.
StellarAddressParseResult parseStellarAddress(String input) {
  final result = parse(input);
  return StellarAddressParseResult._(
      result.kind != null && result.error == null, result);
}
