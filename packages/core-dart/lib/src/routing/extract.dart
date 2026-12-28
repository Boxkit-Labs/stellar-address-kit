import '../address/detect.dart';
import '../muxed/decode.dart';

enum RoutingSource { muxed, memo, none }

enum SeverityLevel { info, warn, error }

class RoutingWarning {
  final String code;
  final SeverityLevel severity;
  final String message;
  final Map<String, String>? context;
  final ({String original, String normalized})? normalization;

  const RoutingWarning({
    required this.code,
    required this.severity,
    required this.message,
    this.context,
    this.normalization,
  });
}

class RoutingInput {
  final String? destination;
  final String? address;
  final String? memoType;
  final Object? memoValue;
  final bool allowHashRouting;
  final SeverityLevel minSeverityLevel;

  const RoutingInput({
    this.destination,
    this.address,
    this.memoType,
    this.memoValue,
    this.allowHashRouting = false,
    this.minSeverityLevel = SeverityLevel.info,
  });
}

class RoutingResult {
  final String? destinationBaseAccount;
  final String? routingId;
  final RoutingSource routingSource;
  final List<RoutingWarning> warnings;

  const RoutingResult({
    required this.destinationBaseAccount,
    required this.routingId,
    required this.routingSource,
    required this.warnings,
  });
}

final _hidden = RegExp(
  r'[\s\x00-\x1F\x7F-\x9F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u2066-\u2069\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF0-\uFFF8]',
);

int _rank(SeverityLevel s) {
  switch (s) {
    case SeverityLevel.info:
      return 0;
    case SeverityLevel.warn:
      return 1;
    case SeverityLevel.error:
      return 2;
  }
}

List<RoutingWarning> _filter(List<RoutingWarning> warnings, SeverityLevel min) {
  final r = _rank(min);
  return warnings.where((w) => _rank(w.severity) >= r).toList();
}

String? _normalizeNumericId(String raw, List<RoutingWarning> warnings) {
  final trimmed = raw.trim();
  if (trimmed.isEmpty || !RegExp(r'^[0-9]+$').hasMatch(trimmed)) return null;
  final normalized = trimmed.replaceFirst(RegExp(r'^0+(?=\d)'), '');
  if (normalized != trimmed) {
    warnings.add(RoutingWarning(
      code: 'NON_CANONICAL_ROUTING_ID',
      severity: SeverityLevel.warn,
      message: 'Memo routing ID had leading zeros. Normalized to canonical decimal.',
      normalization: (original: trimmed, normalized: normalized),
    ));
  }
  // uint64 range check
  try {
    final v = BigInt.parse(normalized);
    if (v < BigInt.zero || v > BigInt.parse('18446744073709551615')) return null;
  } catch (_) {
    return null;
  }
  return normalized;
}

bool _isHex32(String v) => RegExp(r'^[0-9a-fA-F]{64}$').hasMatch(v);

String _memoTypeName(String? v) => (v ?? 'none').toLowerCase();

RoutingResult extractRouting(RoutingInput input) {
  final warnings = <RoutingWarning>[];
  final rawDestination = (input.destination ?? input.address ?? '').toString();
  final sanitized = rawDestination.replaceAll(_hidden, '').trim();
  if (sanitized != rawDestination) {
    warnings.add(const RoutingWarning(
      code: 'SANITIZED_HIDDEN_CHARS',
      severity: SeverityLevel.info,
      message: 'Destination was sanitized by removing hidden characters and surrounding whitespace.',
    ));
  }
  final dest = sanitized.toUpperCase();
  RoutingResult result(String? base, String? routingId, RoutingSource source, [List<RoutingWarning> extra = const []]) {
    return RoutingResult(
      destinationBaseAccount: base,
      routingId: routingId,
      routingSource: source,
      warnings: _filter([...warnings, ...extra], input.minSeverityLevel),
    );
  }

  if (dest.isEmpty) {
    return result(null, null, RoutingSource.none, const [
      RoutingWarning(code: 'INVALID_DESTINATION', severity: SeverityLevel.error, message: 'Destination is required'),
    ]);
  }
  if (dest.startsWith('C')) {
    return result(null, null, RoutingSource.none, [
      const RoutingWarning(code: 'INVALID_DESTINATION', severity: SeverityLevel.error, message: 'C address is not a valid destination', context: {'destinationKind': 'C'}),
    ]);
  }
  if (dest != sanitized) {
    warnings.add(RoutingWarning(
      code: 'NON_CANONICAL_ADDRESS',
      severity: SeverityLevel.warn,
      message: 'Address normalized to uppercase',
      normalization: (original: sanitized, normalized: dest),
    ));
  }

  String? base;
  String? routingId;
  var source = RoutingSource.none;

  if (dest.startsWith('M')) {
    try {
      final decoded = MuxedDecoder.decodeMuxedString(dest);
      base = decoded.baseG;
      routingId = decoded.id.toString();
      source = RoutingSource.muxed;
    } catch (_) {
      return result(null, null, RoutingSource.none, const [
        RoutingWarning(code: 'INVALID_DESTINATION', severity: SeverityLevel.error, message: 'Invalid M address'),
      ]);
    }
  } else if (dest.startsWith('G')) {
    final kind = detect(dest);
    if (kind == null) {
      return result(null, null, RoutingSource.none, const [
        RoutingWarning(code: 'INVALID_DESTINATION', severity: SeverityLevel.error, message: 'Invalid G address'),
      ]);
    }
    base = dest;
  } else {
    return result(null, null, RoutingSource.none, const [
      RoutingWarning(code: 'INVALID_DESTINATION', severity: SeverityLevel.error, message: 'Invalid destination address'),
    ]);
  }

  if (source == RoutingSource.muxed) {
    return result(base, routingId, source);
  }

  final memoType = _memoTypeName(input.memoType);
  final memoValue = input.memoValue == null ? '' : input.memoValue.toString();
  if (memoType == 'none' || memoType == 'memo_none' || memoValue == '') {
    return result(base, null, RoutingSource.none);
  }

  if (memoType == 'id' || memoType == 'memo_id') {
    final normalized = _normalizeNumericId(memoValue, warnings);
    if (normalized == null) {
      return result(base, null, RoutingSource.none, const [
        RoutingWarning(code: 'INVALID_MEMO', severity: SeverityLevel.error, message: 'MEMO_ID must be a canonical uint64 decimal string'),
      ]);
    }
    return result(base, normalized, RoutingSource.memo);
  }
  if (memoType == 'text' || memoType == 'memo_text') {
    final normalized = _normalizeNumericId(memoValue, warnings);
    if (normalized == null) {
      return result(base, null, RoutingSource.none, const [
        RoutingWarning(code: 'MEMO_TEXT_UNROUTABLE', severity: SeverityLevel.warn, message: 'MEMO_TEXT is not a numeric routing ID'),
      ]);
    }
    return result(base, normalized, RoutingSource.memo);
  }
  if (memoType == 'hash' || memoType == 'memo_hash' || memoType == 'return' || memoType == 'memo_return') {
    final short = memoType.replaceFirst('memo_', '');
    if (!input.allowHashRouting) {
      return result(base, null, RoutingSource.none, [
        RoutingWarning(code: 'UNSUPPORTED_MEMO_TYPE', severity: SeverityLevel.warn, message: 'Memo type $short is not supported for routing.', context: {'memoType': short}),
      ]);
    }
    final trimmed = memoValue.trim();
    if (!_isHex32(trimmed)) {
      return result(base, null, RoutingSource.none, [
        RoutingWarning(code: 'MEMO_TEXT_UNROUTABLE', severity: SeverityLevel.warn, message: 'MEMO_${short.toUpperCase()} must be a 32-byte hex string when hash routing is enabled'),
      ]);
    }
    return result(base, trimmed.toLowerCase(), RoutingSource.memo);
  }

  return result(base, null, RoutingSource.none, [
    RoutingWarning(code: 'UNSUPPORTED_MEMO_TYPE', severity: SeverityLevel.warn, message: 'Unrecognized memo type: $memoType', context: const {'memoType': 'unknown'}),
  ]);
}
