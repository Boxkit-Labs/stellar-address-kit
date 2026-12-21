import 'detect.dart';
import 'codes.dart';

/// Parses a [String] into a [ParseResult].
/// Normalizes the input to uppercase and returns an error if the format is unrecognized.
ParseResult parse(String input) {
  final kind = detect(input);
  if (kind == null) {
    return ParseResult(
      kind: null,
      address: input,
      error: AddressError(
        code: ErrorCode.unknownPrefix,
        input: input,
        message: 'Invalid address',
      ),
    );
  }

  return ParseResult(
    kind: kind,
    address: input.toUpperCase(),
  );
}
