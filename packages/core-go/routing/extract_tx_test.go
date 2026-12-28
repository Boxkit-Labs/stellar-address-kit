package routing

import "testing"

func TestExtractAllRoutingFromTx_HorizonRecord(t *testing.T) {
	memo := "42"
	out, err := ExtractAllRoutingFromTx(map[string]interface{}{
		"memo_type": "id",
		"memo":      memo,
		"operations": []interface{}{
			map[string]interface{}{"type": "payment", "destination": "GAYCUYT553C5LHVE2XPW5GMEJT4BXGM7AHMJWLAPZP53KJO7EIQADRSI"},
			map[string]interface{}{"type": "manage_data", "name": "x"},
			map[string]interface{}{"type": "path_payment_strict_send", "destination": "GAYCUYT553C5LHVE2XPW5GMEJT4BXGM7AHMJWLAPZP53KJO7EIQADRSI"},
		},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(out) != 2 {
		t.Fatalf("expected 2 results, got %d", len(out))
	}
	if out[0].OperationIndex != 0 || out[0].OperationType != "payment" {
		t.Fatalf("unexpected first result: %+v", out[0])
	}
	if out[0].Routing.RoutingID == nil || *out[0].Routing.RoutingID != "42" {
		t.Fatalf("expected routing id 42, got %+v", out[0].Routing.RoutingID)
	}
	if out[0].Routing.RoutingSource != RoutingSourceMemo {
		t.Fatalf("expected memo source, got %s", out[0].Routing.RoutingSource)
	}
	if out[1].OperationIndex != 2 || out[1].OperationType != "pathPaymentStrictSend" {
		t.Fatalf("unexpected second result: %+v", out[1])
	}
}
