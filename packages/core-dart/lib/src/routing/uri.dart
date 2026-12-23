import 'dart:convert';
import 'dart:typed_data';
import '../address/parse.dart';

class URIRoutingErrorCode {
  static const String invalidUri = 'INVALID_URI';
  static const String unsupportedOperation = 'UNSUPPORTED_OPERATION';
  static const String missingDestination = 'MISSING_DESTINATION';
  static const String invalidEncoding = 'INVALID_ENCODING';
}

class URIRoutingError {
  final String code;
  final String message;
  const URIRoutingError({required this.code, required this.message});
}

class URIRoutingValue {
  final String destination;
  final String? memo;
  final String? memoType;
  final String? amount;
  final String? assetCode;
  final String? assetIssuer;
  const URIRoutingValue({required this.destination, this.memo, this.memoType, this.amount, this.assetCode, this.assetIssuer});
}

class URIRoutingResult {
  final bool ok;
  final URIRoutingValue? value;
  final URIRoutingError? error;
  const URIRoutingResult._({required this.ok, this.value, this.error});
  factory URIRoutingResult.success(URIRoutingValue value) => URIRoutingResult._(ok: true, value: value);
  factory URIRoutingResult.failure(String code, String message) => URIRoutingResult._(ok: false, error: URIRoutingError(code: code, message: message));
}

final RegExp _hexRe = RegExp(r'^[0-9a-fA-F]+$');

String? _safeDecode(String s) {
  try { return Uri.decodeComponent(s.replaceAll('+', '%20')); } catch (_) { return null; }
}

Uint8List? _decodeBase64Memo(String input) {
  final normalized = input.trim().replaceAll('-', '+').replaceAll('_', '/');
  if (normalized.isEmpty) return null;
  if (RegExp(r'[^A-Za-z0-9+/=]').hasMatch(normalized)) return null;
  final pad = normalized.length % 4;
  if (pad == 1) return null;
  final padded = normalized + (pad == 0 ? '' : '=' * (4 - pad));
  try { return Uint8List.fromList(base64.decode(padded)); } catch (_) {
    try { return Uint8List.fromList(base64Url.decode(normalized)); } catch (_) { return null; }
  }
}

bool _isHex32(String v) => v.length == 64 && _hexRe.hasMatch(v);
String _bytesToHex(Uint8List bytes) { final sb = StringBuffer(); for (final b in bytes) { sb.write(b.toRadixString(16).padLeft(2, '0')); } return sb.toString(); }

class _MemoNorm { final String? value; final URIRoutingError? error; const _MemoNorm._(this.value, this.error); factory _MemoNorm.ok(String? v) => _MemoNorm._(v, null); factory _MemoNorm.err(String code, String msg) => _MemoNorm._(null, URIRoutingError(code: code, message: msg)); }

_MemoNorm _normalizeMemoValue(String? memoType, String? memo) {
  if (memo == null) return _MemoNorm.ok(null);
  if (memoType == null) return _MemoNorm.ok(memo);
  final t = memoType.trim().toUpperCase();
  if (t != 'MEMO_HASH' && t != 'MEMO_RETURN') return _MemoNorm.ok(memo);
  final trimmed = memo.trim();
  if (_isHex32(trimmed)) return _MemoNorm.ok(trimmed.toLowerCase());
  final bytes = _decodeBase64Memo(trimmed);
  if (bytes == null || bytes.length != 32) {
    return _MemoNorm.err(URIRoutingErrorCode.invalidEncoding, 'MEMO_HASH/MEMO_RETURN must be 32 bytes encoded as hex or base64.');
  }
  return _MemoNorm.ok(_bytesToHex(bytes));
}

/// Extracts SEP-0007 web+stellar:pay routing fields without throwing.
URIRoutingResult extractRoutingFromURI(String uri) {
  final trimmed = uri.trim();
  if (trimmed.isEmpty) return URIRoutingResult.failure(URIRoutingErrorCode.invalidUri, 'URI must be a non-empty string.');
  final lower = trimmed.toLowerCase();
  if (!lower.startsWith('web+stellar:')) return URIRoutingResult.failure(URIRoutingErrorCode.invalidUri, 'URI must use the web+stellar: scheme.');
  final rest = trimmed.substring('web+stellar:'.length);
  final qIdx = rest.indexOf('?');
  final opPart = qIdx >= 0 ? rest.substring(0, qIdx) : rest;
  final query = qIdx >= 0 ? rest.substring(qIdx + 1) : '';
  final operation = opPart.replaceFirst(RegExp(r'^/+'), '');
  if (operation.isEmpty) return URIRoutingResult.failure(URIRoutingErrorCode.invalidUri, 'Missing web+stellar operation.');
  if (operation.toLowerCase() != 'pay') {
    return URIRoutingResult.failure(URIRoutingErrorCode.unsupportedOperation, "Unsupported web+stellar operation '$operation'. Only 'pay' is supported.");
  }
  final params = <String, String>{};
  if (query.isNotEmpty) {
    for (final part in query.split('&')) {
      if (part.isEmpty) continue;
      final eq = part.indexOf('=');
      final rawKey = eq >= 0 ? part.substring(0, eq) : part;
      final rawValue = eq >= 0 ? part.substring(eq + 1) : '';
      final key = _safeDecode(rawKey);
      final value = _safeDecode(rawValue);
      if (key == null || value == null) return URIRoutingResult.failure(URIRoutingErrorCode.invalidEncoding, 'URI contains invalid percent-encoding.');
      params.putIfAbsent(key, () => value);
    }
  }
  final destination = params['destination'];
  if (destination == null || destination.trim().isEmpty) {
    return URIRoutingResult.failure(URIRoutingErrorCode.missingDestination, "Missing required 'destination' parameter.");
  }
  final parsedDest = parseStellarAddress(destination);
  if (!parsedDest.valid) {
    return URIRoutingResult.failure(URIRoutingErrorCode.invalidUri, 'Invalid destination address: ${parsedDest.error?.code}.');
  }
  final memoType = params['memo_type'];
  final memo = params['memo'];
  final memoNorm = _normalizeMemoValue(memoType, memo);
  if (memoNorm.error != null) return URIRoutingResult.failure(memoNorm.error!.code, memoNorm.error!.message);
  return URIRoutingResult.success(URIRoutingValue(
    destination: destination,
    memo: memoNorm.value,
    memoType: memoType,
    amount: params['amount'],
    assetCode: params['asset_code'],
    assetIssuer: params['asset_issuer'],
  ));
}
