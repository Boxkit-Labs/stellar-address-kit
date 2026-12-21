import 'safe_routing_id.dart';

class NormalizeResult {
  final String? normalized;

  NormalizeResult({this.normalized});
}

final BigInt uint64Max = SafeRoutingId.uint64Max;
final RegExp digitsOnly = RegExp(r'^\d+$');

/// Strict normalizer for MEMO_ID type.
/// A MEMO_ID must be a non-empty string of digits parseable as a uint64.
/// Leading zeros are invalid (except the canonical "0").
/// Returns null if the value cannot be used as a routing ID.
NormalizeResult normalizeMemoId(String s) {
  if (s.isEmpty || !digitsOnly.hasMatch(s)) {
    return NormalizeResult(normalized: null);
  }

  if (s.length > 1 && s.startsWith('0')) {
    final stripped = BigInt.parse(s).toString();
    if (SafeRoutingId.tryParseStrict(stripped) == null) {
      return NormalizeResult(normalized: null);
    }
    return NormalizeResult(normalized: stripped);
  }

  if (SafeRoutingId.tryParseStrict(s) == null) {
    return NormalizeResult(normalized: null);
  }

  return NormalizeResult(normalized: s);
}

/// Normalizer for MEMO_TEXT type — tries to parse a numeric routing ID.
/// Leading zeros are stripped; non-numeric values return null.
NormalizeResult normalizeMemoTextId(String s) {
  if (s.isEmpty || !digitsOnly.hasMatch(s)) {
    return NormalizeResult(normalized: null);
  }

  var normalized = s.replaceFirst(RegExp(r'^0+'), '');
  if (normalized.isEmpty) {
    normalized = '0';
  }

  if (SafeRoutingId.tryParse(normalized) == null) {
    return NormalizeResult(normalized: null);
  }

  return NormalizeResult(normalized: normalized);
}
