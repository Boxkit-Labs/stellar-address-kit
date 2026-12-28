import 'package:stellar_address_kit/stellar_address_kit.dart';
import 'package:test/test.dart';

void main() {
  const g = 'GAYCUYT553C5LHVE2XPW5GMEJT4BXGM7AHMJWLAPZP53KJO7EIQADRSI';

  test('extractAllRoutingFromTx extracts payment ops from Horizon record', () {
    final out = extractAllRoutingFromTx({
      'memo_type': 'id',
      'memo': '42',
      'operations': [
        {'type': 'payment', 'destination': g},
        {'type': 'manage_data', 'name': 'x'},
        {'type': 'path_payment_strict_receive', 'destination': g},
      ],
    });

    expect(out, hasLength(2));
    expect(out[0].operationIndex, 0);
    expect(out[0].operationType, 'payment');
    expect(out[0].routing.destinationBaseAccount, g);
    expect(out[0].routing.routingId, '42');
    expect(out[0].routing.routingSource, RoutingSource.memo);

    expect(out[1].operationIndex, 2);
    expect(out[1].operationType, 'pathPaymentStrictReceive');
  });
}
