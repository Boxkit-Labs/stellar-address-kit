import 'dart:convert';
import 'package:test/test.dart';
import 'package:stellar_address_kit/stellar_address_kit.dart';

const g = 'GAYCUYT553C5LHVE2XPW5GMEJT4BXGM7AHMJWLAPZP53KJO7EIQADRSI';

void main() {
  group('extractRoutingFromURI (SEP-0007)', () {
    test('parses a valid web+stellar:pay URI', () {
      final uri = 'web+stellar:pay?destination=$g&amount=10.5&asset_code=USDC&asset_issuer=GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN&memo=hello&memo_type=MEMO_TEXT';
      final res = extractRoutingFromURI(uri);
      expect(res.ok, isTrue);
      expect(res.value!.destination, g);
      expect(res.value!.amount, '10.5');
      expect(res.value!.assetCode, 'USDC');
      expect(res.value!.memo, 'hello');
      expect(res.value!.memoType, 'MEMO_TEXT');
    });
    test('percent-decodes parameters safely', () {
      final res = extractRoutingFromURI('web+stellar:pay?destination=$g&memo=hello%20world&memo_type=MEMO_TEXT');
      expect(res.ok, isTrue);
      expect(res.value!.memo, 'hello world');
    });
    test('converts base64 MEMO_HASH to 32-byte hex', () {
      final bytes = List<int>.generate(32, (i) => i);
      final b64 = base64.encode(bytes);
      final res = extractRoutingFromURI('web+stellar:pay?destination=$g&memo_type=MEMO_HASH&memo=${Uri.encodeComponent(b64)}');
      expect(res.ok, isTrue);
      expect(res.value!.memo, bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join());
    });
    test('converts base64 MEMO_RETURN to 32-byte hex', () {
      final bytes = List<int>.filled(32, 0xab);
      final b64 = base64.encode(bytes);
      final res = extractRoutingFromURI('web+stellar:pay?destination=$g&memo_type=MEMO_RETURN&memo=${Uri.encodeComponent(b64)}');
      expect(res.ok, isTrue);
      expect(res.value!.memo, bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join());
    });
    test('accepts MEMO_HASH already provided as 32-byte hex', () {
      final hexStr = '11' * 32;
      final res = extractRoutingFromURI('web+stellar:pay?destination=$g&memo_type=MEMO_HASH&memo=$hexStr');
      expect(res.ok, isTrue);
      expect(res.value!.memo, hexStr);
    });
    test('rejects invalid MEMO_HASH encoding/length', () {
      final res = extractRoutingFromURI('web+stellar:pay?destination=$g&memo_type=MEMO_HASH&memo=not-base64!!');
      expect(res.ok, isFalse);
      expect(res.error!.code, 'INVALID_ENCODING');
    });
    test('rejects unsupported operations like tx', () {
      final res = extractRoutingFromURI('web+stellar:tx?xdr=AAAA');
      expect(res.ok, isFalse);
      expect(res.error!.code, 'UNSUPPORTED_OPERATION');
    });
    test('rejects non web+stellar scheme', () {
      final res = extractRoutingFromURI('https://example.com/pay?destination=x');
      expect(res.ok, isFalse);
      expect(res.error!.code, 'INVALID_URI');
    });
    test('rejects missing destination', () {
      final res = extractRoutingFromURI('web+stellar:pay?amount=10');
      expect(res.ok, isFalse);
      expect(res.error!.code, 'MISSING_DESTINATION');
    });
    test('rejects malformed percent-encoding', () {
      final res = extractRoutingFromURI('web+stellar:pay?destination=$g&memo=%E0%A4%A');
      expect(res.ok, isFalse);
      expect(res.error!.code, 'INVALID_ENCODING');
    });
    test('rejects invalid destination address', () {
      final res = extractRoutingFromURI('web+stellar:pay?destination=NOT_AN_ADDRESS');
      expect(res.ok, isFalse);
      expect(res.error!.code, 'INVALID_URI');
    });
  });
}
