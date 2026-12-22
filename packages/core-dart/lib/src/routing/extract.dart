import '../address/codes.dart';
import '../address/detect.dart';
import '../muxed/decode.dart';
import 'safe_routing_id.dart';

enum RoutingSource { muxed, memo, none }
enum WarningSeverity { info, warn, error }

class RoutingInput {
  final String destination;
  final String memoType;
  final String? memoValue;
  final bool allowHashRouting;
  final WarningSeverity minSeverityLevel;
  const RoutingInput({
    required this.destination,
    this.memoType = 'none',
    this.memoValue,
    this.allowHashRouting = false,
    this.minSeverityLevel = WarningSeverity.info,
  });
}

class RoutingNormalization {
  final String original;
  final String normalized;
  const RoutingNormalization({required this.original, required this.normalized});
  Map<String, String> toJson() => {'original': original, 'normalized': normalized};
}

class RoutingWarning {
  final String code;
  final WarningSeverity severity;
  final String message;
  final Map<String, String>? context;
  final RoutingNormalization? normalization;
  const RoutingWarning({required this.code, required this.severity, required this.message, this.context, this.normalization});
  Map<String, dynamic> toJson() => {
    'code': code,
    'severity': severity.name,
    'message': message,
    if (context != null) 'context': context,
    if (normalization != null) 'normalization': normalization!.toJson(),
  };
}

class RoutingResult {
  final String? destinationBaseAccount;
  final String? routingId;
  final RoutingSource source;
  final List<RoutingWarning> warnings;
  final BigInt? id;
  final SafeRoutingId? safeId;
  final RoutingWarning? destinationError;
  const RoutingResult({
    required this.destinationBaseAccount,
    required this.routingId,
    required this.source,
    required this.warnings,
    required this.id,
    required this.safeId,
    this.destinationError,
  });
  String get routingSource => source.name;
  String? get idString => routingId;
}

final RegExp _hiddenChars = RegExp(
  r'[\u0000-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F-\u1160\u17B4-\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFE00-\uFE0F\uFEFF\uFFF0-\uFFF8]',
);
final RegExp _digits = RegExp(r'^\d+$');
final RegExp _hash = RegExp(r'^[0-9a-fA-F]{64}$');

/// Synchronous, non-throwing deposit routing extraction.
RoutingResult extractRoutingSync(RoutingInput input) {
  final warnings = <RoutingWarning>[];
  final cleaned = input.destination.replaceAll(_hiddenChars, '').trim();
  if (cleaned != input.destination) {
    warnings.add(const RoutingWarning(
      code: 'SANITIZED_HIDDEN_CHARS',
      severity: WarningSeverity.info,
      message: 'Destination was sanitized by removing hidden characters and surrounding whitespace.',
    ));
  }
  final canonical = cleaned.toUpperCase();
  if (canonical != cleaned) {
    warnings.add(RoutingWarning(
      code: 'NON_CANONICAL_ADDRESS',
      severity: WarningSeverity.warn,
      message: 'Address normalized to uppercase',
      normalization: RoutingNormalization(original: cleaned, normalized: canonical),
    ));
  }

  String? base;
  String? routingId;
  var source = RoutingSource.none;
  RoutingWarning? destinationError;
  final kind = detect(canonical);
  if (kind == AddressKind.c) {
    destinationError = const RoutingWarning(
      code: 'INVALID_DESTINATION',
      severity: WarningSeverity.error,
      message: 'C address is not a valid destination',
      context: {'destinationKind': 'C'},
    );
    warnings.add(destinationError);
  } else if (kind == AddressKind.g) {
    base = canonical;
  } else if (kind == AddressKind.m) {
    try {
      final decoded = MuxedDecoder.decodeMuxedString(canonical);
      base = decoded.baseG;
      routingId = decoded.id.toString();
      source = RoutingSource.muxed;
      if (input.memoType != 'none') {
        warnings.add(const RoutingWarning(
          code: 'MEMO_IGNORED_FOR_MUXED',
          severity: WarningSeverity.info,
          message: 'Memo was ignored because the M-address already contains a routing ID.',
        ));
      }
    } catch (_) {
      destinationError = const RoutingWarning(
        code: 'INVALID_STRKEY',
        severity: WarningSeverity.error,
        message: 'Destination is not a valid Stellar address.',
      );
      warnings.add(destinationError);
    }
  } else {
    destinationError = const RoutingWarning(
      code: 'INVALID_STRKEY',
      severity: WarningSeverity.error,
      message: 'Destination is not a valid Stellar address.',
    );
    warnings.add(destinationError);
  }

  if (base != null && source != RoutingSource.muxed) {
    final memoValue = input.memoValue ?? '';
    if (input.memoType == 'id' || input.memoType == 'text') {
      if (_digits.hasMatch(memoValue) && memoValue.isNotEmpty) {
        final safe = SafeRoutingId.tryParse(memoValue);
        if (safe != null) {
          routingId = safe.value;
          source = RoutingSource.memo;
          if (routingId != memoValue) {
            warnings.add(RoutingWarning(
              code: 'NON_CANONICAL_ROUTING_ID',
              severity: WarningSeverity.warn,
              message: 'Memo routing ID had leading zeros. Normalized to canonical decimal.',
              normalization: RoutingNormalization(original: memoValue, normalized: routingId),
            ));
          }
        } else if (input.memoType == 'id') {
          warnings.add(const RoutingWarning(
            code: 'MEMO_ID_INVALID_FORMAT',
            severity: WarningSeverity.warn,
            message: 'MEMO_ID must be an unsigned 64-bit integer.',
          ));
        }
      } else if (input.memoType == 'id') {
        warnings.add(const RoutingWarning(
          code: 'MEMO_ID_INVALID_FORMAT',
          severity: WarningSeverity.warn,
          message: 'MEMO_ID must be an unsigned 64-bit integer.',
        ));
      } else if (memoValue.isNotEmpty) {
        warnings.add(const RoutingWarning(
          code: 'MEMO_TEXT_UNROUTABLE',
          severity: WarningSeverity.info,
          message: 'MEMO_TEXT is not a numeric routing ID and was not used for routing.',
        ));
      }
    } else if (input.memoType == 'hash' || input.memoType == 'return') {
      if (input.allowHashRouting) {
        if (_hash.hasMatch(memoValue)) {
          routingId = memoValue.toLowerCase();
          source = RoutingSource.memo;
        } else {
          warnings.add(RoutingWarning(
            code: 'MEMO_TEXT_UNROUTABLE',
            severity: WarningSeverity.warn,
            message: 'Memo type ${input.memoType} must be a 32-byte hexadecimal value.',
          ));
        }
      } else {
        warnings.add(RoutingWarning(
          code: 'UNSUPPORTED_MEMO_TYPE',
          severity: WarningSeverity.warn,
          message: 'Memo type ${input.memoType} is not supported for routing.',
          context: {'memoType': input.memoType},
        ));
      }
    } else if (input.memoType != 'none') {
      warnings.add(RoutingWarning(
        code: 'UNSUPPORTED_MEMO_TYPE',
        severity: WarningSeverity.warn,
        message: 'Unrecognized memo type: ${input.memoType}',
        context: const {'memoType': 'unknown'},
      ));
    }
  }

  final filtered = warnings.where((w) => w.severity.index >= input.minSeverityLevel.index).toList();
  final exactId = routingId == null || !_digits.hasMatch(routingId)
      ? null
      : BigInt.parse(routingId);
  return RoutingResult(
    destinationBaseAccount: base,
    routingId: routingId,
    source: source,
    warnings: List.unmodifiable(filtered),
    id: exactId,
    safeId: routingId == null ? null : SafeRoutingId.tryParse(routingId),
    destinationError: destinationError,
  );
}

/// Alias kept concise for consumers that prefer the task name.
RoutingResult extractRouting(RoutingInput input) => extractRoutingSync(input);
