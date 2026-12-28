/// Routing result types with web-safe routing ID accessors.
///
/// Exposes the [SafeRoutingId] wrapper so browser contexts (Flutter Web)
/// never have to push 64-bit routing IDs through a JS `Number`.
library;

import '../address/codes.dart'
    show Normalization, WarningContext, WarningSeverity;
import 'safe_routing_id.dart';

/// Identifies the mechanism used to resolve a routing ID.
enum RoutingSource {
  /// The routing ID was extracted directly from a Muxed address (M-address).
  muxed,

  /// The routing ID was extracted from the transaction's MEMO field (ID or TEXT).
  memo,

  /// No routing ID could be resolved.
  none;

  /// Returns a human-friendly description of the routing source.
  String toDisplayString() {
    switch (this) {
      case RoutingSource.muxed:
        return 'Routed via muxed address (M-address)';
      case RoutingSource.memo:
        return 'Routed via memo ID';
      case RoutingSource.none:
        return 'No routing source detected';
    }
  }
}

/// Represents a non-blocking notification emitted during routing resolution.
class RoutingWarning {
  /// The unique code identifying the warning type.
  final String code;

  /// The severity of the warning (info, warn, error).
  final String severity;

  /// A descriptive message explaining the warning.
  final String message;

  /// `{ original, normalized }` payload, set for `NON_CANONICAL_ADDRESS` and
  /// `NON_CANONICAL_ROUTING_ID`.
  final Normalization? normalization;

  /// Contextual metadata, set for `INVALID_DESTINATION` (`destinationKind`)
  /// and `UNSUPPORTED_MEMO_TYPE` (`memoType`: hash, return or unknown).
  final WarningContext? context;

  const RoutingWarning({
    required this.code,
    required this.severity,
    required this.message,
    this.normalization,
    this.context,
  });

  /// Emitted when a memo is present alongside a muxed address but does not
  /// carry a routing ID.
  static const memoIgnored = RoutingWarning(
    code: 'MEMO_IGNORED_FOR_MUXED',
    severity: 'info',
    message:
        'Memo present with M-address. Any potential routing ID in memo is ignored.',
  );

  /// Emitted when both an M-address and a routing memo ID are present.
  static const memoPresentWithMuxed = RoutingWarning(
    code: 'MEMO_PRESENT_WITH_MUXED',
    severity: 'warn',
    message:
        'Routing ID found in both M-address and Memo. M-address ID takes precedence.',
  );

  /// Emitted when the destination is a contract (C) address.
  static const invalidDestination = RoutingWarning(
    code: 'INVALID_DESTINATION',
    severity: 'error',
    message: 'C address is not a valid destination',
    context: WarningContext(destinationKind: 'C'),
  );

  /// Emitted when the transaction sender is detected as a smart contract.
  static const contractSender = RoutingWarning(
    code: 'CONTRACT_SENDER_DETECTED',
    severity: 'info',
    message: 'Contract source detected. Routing state cleared.',
  );

  /// Emitted when SEP-0029 requires a memo but no routing ID was supplied.
  static const missingRequiredMemo = RoutingWarning(
    code: 'MISSING_REQUIRED_MEMO',
    severity: 'error',
    message:
        'Destination account requires a memo, but no routing ID was provided.',
  );

  /// Emitted when invisible/non-printable characters or surrounding whitespace
  /// are removed from the destination before address parsing.
  static const sanitizedHiddenChars = RoutingWarning(
    code: 'SANITIZED_HIDDEN_CHARS',
    severity: 'info',
    message:
        'Destination was sanitized by removing hidden characters and surrounding whitespace.',
  );

  /// JSON shape shared with core-ts and core-go:
  /// `{ code, severity, message, normalization?, context? }`.
  Map<String, Object> toJson() => {
        'code': code,
        'severity': severity,
        'message': message,
        if (normalization != null) 'normalization': normalization!.toJson(),
        if (context != null) 'context': context!.toJson(),
      };

  @override
  String toString() => '[$severity] $code: $message';

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is RoutingWarning &&
          runtimeType == other.runtimeType &&
          code == other.code &&
          severity == other.severity &&
          message == other.message &&
          normalization == other.normalization &&
          context == other.context;

  @override
  int get hashCode =>
      Object.hash(code, severity, message, normalization, context);
}

/// Returns the warnings whose severity is at least [minSeverityLevel], in
/// their original order. A `null` or unrecognised threshold keeps every
/// warning, so a typo in a strict configuration never hides a warning.
List<RoutingWarning> filterWarningsBySeverity(
  List<RoutingWarning> warnings,
  String? minSeverityLevel,
) =>
    warnings
        .where((w) => WarningSeverity.meets(w.severity, minSeverityLevel))
        .toList();

/// Details of a terminal error encountered during destination account parsing.
class DestinationError {
  /// The [ErrorCode] identifying the failure reason.
  final String code;

  /// A human-readable error message.
  final String message;

  DestinationError({required this.code, required this.message});
}

/// Exception thrown when the routing input is fundamentally malformed.
class ExtractRoutingException implements Exception {
  final String message;
  const ExtractRoutingException(this.message);

  @override
  String toString() => 'ExtractRoutingException: $message';
}

/// The set of parameters required to resolve a deposit route.
class RoutingInput {
  /// The destination address (G, M, or C) from the payment operation.
  final String destination;

  /// The type of memo attached to the transaction (none, id, text, hash, return).
  final String memoType;

  /// The raw value of the memo field, if any.
  final String? memoValue;

  /// The source account address of the transaction.
  final String? sourceAccount;

  /// Minimum [WarningSeverity] to include in the result (`info`, `warn` or
  /// `error`). `null` (the default) or an unrecognised value keeps every
  /// warning.
  final String? minSeverityLevel;

  RoutingInput({
    required this.destination,
    required this.memoType,
    this.memoValue,
    this.sourceAccount,
    this.minSeverityLevel,
  });
}

/// Immutable result object returned from routing resolution.
///
/// Holds the [source] tag indicating how the route was resolved,
/// an optional numeric [id] extracted from the address or memo,
/// and any [warnings] emitted during resolution.
///
/// ## Flutter Web precision safety
///
/// [id] is a [BigInt], which is exact on every Dart target — including
/// Flutter Web, where plain `int` values compile to JS `Number`s and lose
/// precision above `2^53 - 1`. In browser contexts, serialize the routing
/// ID via [idString] or the [safeId] wrapper instead of ever converting it
/// to `int`/`num`.
final class RoutingResult {
  /// The mechanism that successfully resolved the routing ID.
  final RoutingSource source;

  /// The numeric routing identifier (e.g., User ID), or null if none was found.
  final BigInt? id;

  /// A list of non-blocking warnings encountered during resolution.
  final List<RoutingWarning> warnings;

  /// The classic 'G' address of the destination, even if an 'M' address was provided.
  final String? destinationBaseAccount;

  /// Details of the error if the destination address was unparseable.
  final DestinationError? destinationError;

  RoutingResult({
    required this.source,
    this.id,
    List<RoutingWarning>? warnings,
    this.destinationBaseAccount,
    this.destinationError,
  }) : warnings = List.unmodifiable(warnings ?? const []);

  /// The routing ID as an exact, canonical decimal string, or `null` when
  /// no ID was resolved.
  ///
  /// This is the **web-safe** way to consume [id]: strings never pass
  /// through a JS `Number`, so routing IDs above
  /// `Number.MAX_SAFE_INTEGER` (`9007199254740991`) — up to the uint64
  /// ceiling `18446744073709551615` — keep full precision when running in
  /// a browser context (Flutter Web). Prefer this over `id.toInt()`-style
  /// conversions, which silently truncate there.
  String? get idString => id?.toString();

  /// The routing ID wrapped in a [SafeRoutingId], or `null` when no ID was
  /// resolved.
  ///
  /// [SafeRoutingId] is the BigInt-backed wrapper that guarantees the exact
  /// value survives parsing, comparison, and JSON serialization on all
  /// platforms, including Flutter Web.
  SafeRoutingId? get safeId =>
      id == null ? null : SafeRoutingId.fromBigInt(id!);

  String toDisplayString() {
    switch (source) {
      case RoutingSource.muxed:
        final idStr = id?.toString() ?? 'unknown';
        final base = destinationBaseAccount ?? 'unknown';
        return 'Muxed routing: ID $idStr -> $base';
      case RoutingSource.memo:
        final idStr = id?.toString() ?? 'unknown';
        return 'Memo routing: ID $idStr';
      case RoutingSource.none:
        return 'No routing detected';
    }
  }

  @override
  String toString() =>
      'RoutingResult(source: $source, id: $id, warnings: $warnings, destinationBaseAccount: $destinationBaseAccount, destinationError: $destinationError)';

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is RoutingResult &&
          source == other.source &&
          id == other.id &&
          destinationBaseAccount == other.destinationBaseAccount &&
          destinationError?.code == other.destinationError?.code &&
          _listEquals(warnings, other.warnings);

  @override
  int get hashCode => Object.hash(source, id, destinationBaseAccount,
      destinationError?.code, Object.hashAll(warnings));

  static bool _listEquals(List<RoutingWarning> a, List<RoutingWarning> b) {
    if (a.length != b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (a[i] != b[i]) return false;
    }
    return true;
  }
}
