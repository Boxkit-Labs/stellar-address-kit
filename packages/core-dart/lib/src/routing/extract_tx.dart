import 'extract.dart';
import 'tx_xdr.dart';

class TxRoutingResult {
  final int operationIndex;
  final String operationType;
  final RoutingResult routing;

  const TxRoutingResult({
    required this.operationIndex,
    required this.operationType,
    required this.routing,
  });
}

class ExtractAllRoutingFromTxOptions {
  final bool allowHashRouting;
  final SeverityLevel minSeverityLevel;

  const ExtractAllRoutingFromTxOptions({
    this.allowHashRouting = false,
    this.minSeverityLevel = SeverityLevel.info,
  });
}

const _paymentTypes = {
  'payment': 'payment',
  'path_payment_strict_receive': 'pathPaymentStrictReceive',
  'pathPaymentStrictSend': 'pathPaymentStrictSend',
  'path_payment_strict_send': 'pathPaymentStrictSend',
};

List<TxRoutingResult> extractAllRoutingFromTx(
  Object input, {
  bool allowHashRouting = false,
  SeverityLevel minSeverityLevel = SeverityLevel.info,
}) {
  final options = ExtractAllRoutingFromTxOptions(
    allowHashRouting: allowHashRouting,
    minSeverityLevel: minSeverityLevel,
  );

  if (input is String) {
    final decoded = decodeTransactionEnvelopeXdr(input);
    if (decoded == null) return const [];
    return _fromOps(decoded.operations, decoded.memoType, decoded.memoValue, options);
  }

  if (input is Map) {
    final memoType = input['memo_type']?.toString();
    final memoValue = input['memo']?.toString();
    final ops = input['operations'];
    if (ops is List) {
      return _fromOps(ops, memoType, memoValue, options);
    }
    final envelope = input['envelope_xdr'] ?? input['envelopeXdr'];
    if (envelope is String && envelope.trim().isNotEmpty) {
      return extractAllRoutingFromTx(
        envelope,
        allowHashRouting: allowHashRouting,
        minSeverityLevel: minSeverityLevel,
      );
    }
  }

  return const [];
}

List<TxRoutingResult> _fromOps(
  List<dynamic> operations,
  String? memoType,
  String? memoValue,
  ExtractAllRoutingFromTxOptions options,
) {
  final out = <TxRoutingResult>[];
  for (var i = 0; i < operations.length; i++) {
    final op = operations[i];
    if (op is! Map) continue;
    final rawType = op['type']?.toString() ?? '';
    final normalizedType = _paymentTypes[rawType];
    if (normalizedType == null) continue;
    final destination = (op['destination'] ?? op['to'] ?? '').toString();
    out.add(TxRoutingResult(
      operationIndex: i,
      operationType: normalizedType,
      routing: extractRouting(RoutingInput(
        destination: destination,
        memoType: memoType ?? 'none',
        memoValue: memoValue,
        allowHashRouting: options.allowHashRouting,
        minSeverityLevel: options.minSeverityLevel,
      )),
    ));
  }
  return out;
}
