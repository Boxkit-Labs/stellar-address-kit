import 'package:stellar_address_kit/stellar_address_kit.dart';
import 'package:test/test.dart';

void main() {
  const baseG = 'GAYCUYT553C5LHVE2XPW5GMEJT4BXGM7AHMJWLAPZP53KJO7EIQADRSI';
  const muxedAddress =
      'MAYCUYT553C5LHVE2XPW5GMEJT4BXGM7AHMJWLAPZP53KJO7EIQACABAAAAAAAAAAEVIG';
  const cAddress =
      'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';

  group('extractRoutingSync', () {
    test('decodes muxed routing when no external memo is present', () {
      final result = extractRoutingSync(
        RoutingInput(destination: muxedAddress, memoType: 'none'),
      );

      expect(result.destinationBaseAccount, baseG);
      expect(result.id, BigInt.parse('9007199254740993'));
      expect(result.source, RoutingSource.muxed);
      expect(result.warnings, isEmpty);
      expect(result.destinationError, isNull);
    });

    test(
        'prefers muxed routing over external memo and emits memo-present warning',
        () {
      final result = extractRoutingSync(
        RoutingInput(
          destination: muxedAddress,
          memoType: 'id',
          memoValue: '42',
        ),
      );

      expect(result.destinationBaseAccount, baseG);
      expect(result.id, BigInt.parse('9007199254740993'));
      expect(result.source, RoutingSource.muxed);
      expect(result.destinationError, isNull);
      expect(result.warnings, hasLength(1));
      expect(result.warnings.first.code, 'MEMO_PRESENT_WITH_MUXED');
      expect(result.warnings.first.severity, 'warn');
    });

    test('keeps muxed decode valid when external memo is unroutable', () {
      final result = extractRoutingSync(
        RoutingInput(
          destination: muxedAddress,
          memoType: 'text',
          memoValue: 'not-a-routing-id',
        ),
      );

      expect(result.destinationBaseAccount, baseG);
      expect(result.id, BigInt.parse('9007199254740993'));
      expect(result.source, RoutingSource.muxed);
      expect(result.destinationError, isNull);
      expect(
        result.warnings.map((warning) => warning.code),
        ['MEMO_IGNORED_FOR_MUXED'],
      );
      expect(result.warnings.single.severity, 'info');
    });

    test('preserves existing non-muxed memo routing behavior', () {
      final result = extractRoutingSync(
        RoutingInput(
          destination: baseG,
          memoType: 'id',
          memoValue: '100',
        ),
      );

      expect(result.destinationBaseAccount, baseG);
      expect(result.id, BigInt.from(100));
      expect(result.source, RoutingSource.memo);
      expect(result.warnings, isEmpty);
      expect(result.destinationError, isNull);
    });

    test('returns INVALID_DESTINATION warning for C-addresses', () {
      final result = extractRoutingSync(
        RoutingInput(destination: cAddress, memoType: 'none'),
      );
      expect(result.source, RoutingSource.none);
      expect(result.destinationBaseAccount, isNull);
      expect(result.id, isNull);
      expect(result.destinationError, isNull);
      expect(result.warnings, hasLength(1));
      expect(result.warnings.single.code, 'INVALID_DESTINATION');
      expect(result.warnings.single.severity, 'error');
      expect(result.warnings.single.message, 'C address is not a valid destination');
      expect(result.warnings.single.context?.destinationKind, 'C');
    });

    test('returns structured destinationError for empty destination', () {
      final result = extractRoutingSync(
        RoutingInput(destination: '', memoType: 'none'),
      );
      expect(result.source, RoutingSource.none);
      expect(result.destinationBaseAccount, isNull);
      expect(result.id, isNull);
      expect(result.destinationError?.code, 'UNKNOWN_PREFIX');
      expect(result.destinationError?.message, 'Invalid address');
      expect(result.warnings, isEmpty);
    });

    test('emits contract-sender warning for C-address source account', () {
      final result = extractRoutingSync(
        RoutingInput(
          destination: baseG,
          memoType: 'none',
          sourceAccount: cAddress,
        ),
      );

      expect(result.source, RoutingSource.none);
      expect(result.destinationBaseAccount, isNull);
      expect(result.id, isNull);
      expect(result.destinationError, isNull);
      expect(result.warnings, hasLength(1));
      expect(result.warnings.single.code, 'CONTRACT_SENDER_DETECTED');
    });

    test(
        'emits memo-ignored and contract-sender warnings for muxed + memo + C-address source',
        () {
      final result = extractRoutingSync(
        RoutingInput(
          destination: muxedAddress,
          memoType: 'id',
          memoValue: '42',
          sourceAccount: cAddress,
        ),
      );

      expect(result.source, RoutingSource.none);
      expect(result.destinationBaseAccount, isNull);
      expect(result.id, isNull);
      expect(result.destinationError, isNull);
      expect(result.warnings, hasLength(1));
      expect(result.warnings.single.code, 'CONTRACT_SENDER_DETECTED');
    });

    test('ignores non-C-address source accounts', () {
      final result = extractRoutingSync(
        RoutingInput(
          destination: baseG,
          memoType: 'none',
          sourceAccount: baseG,
        ),
      );

      expect(result.source, RoutingSource.none);
      expect(result.destinationBaseAccount, baseG);
      expect(result.warnings, isEmpty);
    });
  });

  group('extractRouting (async)', () {
    test('decodes muxed routing when no external memo is present', () async {
      await expectLater(
        extractRouting(
            RoutingInput(destination: muxedAddress, memoType: 'none')),
        completion(predicate((RoutingResult result) =>
            result.destinationBaseAccount == baseG &&
            result.id == BigInt.parse('9007199254740993') &&
            result.source == RoutingSource.muxed &&
            result.warnings.isEmpty &&
            result.destinationError == null)),
      );
    });

    test(
        'prefers muxed routing over external memo and emits memo-present warning',
        () async {
      await expectLater(
        extractRouting(RoutingInput(
          destination: muxedAddress,
          memoType: 'id',
          memoValue: '42',
        )),
        completion(predicate((RoutingResult result) =>
            result.destinationBaseAccount == baseG &&
            result.id == BigInt.parse('9007199254740993') &&
            result.source == RoutingSource.muxed &&
            result.destinationError == null &&
            result.warnings.length == 1 &&
            result.warnings.first.code == 'MEMO_PRESENT_WITH_MUXED' &&
            result.warnings.first.severity == 'warn')),
      );
    });

    test('keeps muxed decode valid when external memo is unroutable', () async {
      await expectLater(
        extractRouting(RoutingInput(
          destination: muxedAddress,
          memoType: 'text',
          memoValue: 'not-a-routing-id',
        )),
        completion(predicate((RoutingResult result) =>
            result.destinationBaseAccount == baseG &&
            result.id == BigInt.parse('9007199254740993') &&
            result.source == RoutingSource.muxed &&
            result.destinationError == null &&
            result.warnings.length == 1 &&
            result.warnings.first.code == 'MEMO_IGNORED_FOR_MUXED' &&
            result.warnings.first.severity == 'info')),
      );
    });

    test('preserves existing non-muxed memo routing behavior', () async {
      await expectLater(
        extractRouting(RoutingInput(
          destination: baseG,
          memoType: 'id',
          memoValue: '100',
        )),
        completion(predicate((RoutingResult result) =>
            result.destinationBaseAccount == baseG &&
            result.id == BigInt.from(100) &&
            result.source == RoutingSource.memo &&
            result.warnings.isEmpty &&
            result.destinationError == null)),
      );
    });

    test('returns INVALID_DESTINATION warning for C-addresses as a Future',
        () async {
      final result = await extractRouting(
        RoutingInput(destination: cAddress, memoType: 'none'),
      );
      expect(result.source, RoutingSource.none);
      expect(result.destinationBaseAccount, isNull);
      expect(result.id, isNull);
      expect(result.destinationError, isNull);
      expect(result.warnings, hasLength(1));
      expect(result.warnings.single.code, 'INVALID_DESTINATION');
      expect(result.warnings.single.severity, 'error');
    });

    test('returns structured destinationError for empty destination as a Future',
        () async {
      final result = await extractRouting(
        RoutingInput(destination: '', memoType: 'none'),
      );
      expect(result.source, RoutingSource.none);
      expect(result.destinationBaseAccount, isNull);
      expect(result.id, isNull);
      expect(result.destinationError?.code, 'UNKNOWN_PREFIX');
      expect(result.destinationError?.message, 'Invalid address');
      expect(result.warnings, isEmpty);
    });

    test('emits contract-sender warning for C-address source account',
        () async {
      await expectLater(
        extractRouting(RoutingInput(
          destination: baseG,
          memoType: 'none',
          sourceAccount: cAddress,
        )),
        completion(predicate((RoutingResult result) =>
            result.source == RoutingSource.none &&
            result.destinationBaseAccount == null &&
            result.id == null &&
            result.destinationError == null &&
            result.warnings.length == 1 &&
            result.warnings.single.code == 'CONTRACT_SENDER_DETECTED')),
      );
    });

    test(
        'emits memo-ignored and contract-sender warnings for muxed + memo + C-address source',
        () async {
      await expectLater(
        extractRouting(RoutingInput(
          destination: muxedAddress,
          memoType: 'id',
          memoValue: '42',
          sourceAccount: cAddress,
        )),
        completion(predicate((RoutingResult result) =>
            result.source == RoutingSource.none &&
            result.destinationBaseAccount == null &&
            result.id == null &&
            result.destinationError == null &&
            result.warnings.length == 1 &&
            result.warnings.single.code == 'CONTRACT_SENDER_DETECTED')),
      );
    });
  });

  group('SANITIZED_HIDDEN_CHARS', () {
    final pastedAddresses = <String, String>{
      'controls and surrounding whitespace': '\r\n \t$baseG \t\r\n',
      'zero-width, bidi, variation-selector, and BOM characters':
          '${baseG.substring(0, 8)}\u200B${baseG.substring(8, 20)}\u202E'
              '${baseG.substring(20, 32)}\uFE0F${baseG.substring(32)}\uFEFF',
      'supplementary variation selector':
          '${baseG.substring(0, 28)}\u{E0100}${baseG.substring(28)}',
    };

    for (final entry in pastedAddresses.entries) {
      test('sanitizes a G-address containing ${entry.key}', () {
        final result = extractRoutingSync(
          RoutingInput(destination: entry.value, memoType: 'none'),
        );

        expect(result.destinationBaseAccount, baseG);
        expect(result.id, isNull);
        expect(result.source, RoutingSource.none);
        expect(result.destinationError, isNull);
        expect(result.warnings, hasLength(1));
        expect(result.warnings.single.code, 'SANITIZED_HIDDEN_CHARS');
        expect(result.warnings.single.severity, 'info');
        expect(
          result.warnings.single.message,
          'Destination was sanitized by removing hidden characters and surrounding whitespace.',
        );
      });
    }

    test('sanitizes an M-address before decoding it', () {
      final destination = '\u2066${muxedAddress.substring(0, 16)}\u0000'
          '${muxedAddress.substring(16, 48)}\u200D'
          '${muxedAddress.substring(48)}\u2069';
      final result = extractRoutingSync(
        RoutingInput(destination: destination, memoType: 'none'),
      );

      expect(result.destinationBaseAccount, baseG);
      expect(result.id, BigInt.parse('9007199254740993'));
      expect(result.source, RoutingSource.muxed);
      expect(result.destinationError, isNull);
      expect(result.warnings, [RoutingWarning.sanitizedHiddenChars]);
    });

    test('does not warn when the destination was not modified', () {
      final result = extractRoutingSync(
        RoutingInput(destination: baseG, memoType: 'none'),
      );
      expect(result.warnings, isEmpty);
    });
  });
}
