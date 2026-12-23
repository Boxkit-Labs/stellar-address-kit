package routing

import (
	"encoding/hex"
	"fmt"
	"strings"

	"github.com/stellar/go/xdr"
)

type TxRoutingResult struct {
	OperationIndex int           `json:"operationIndex"`
	OperationType  string        `json:"operationType"`
	Routing        RoutingResult `json:"routing"`
}

type ExtractAllRoutingFromTxOptions struct {
	AllowHashRouting bool
	MinSeverityLevel SeverityLevel
}

func isPaymentOpType(t string) (string, bool) {
	switch t {
	case "payment":
		return "payment", true
	case "path_payment_strict_receive", "pathPaymentStrictReceive":
		return "pathPaymentStrictReceive", true
	case "path_payment_strict_send", "pathPaymentStrictSend":
		return "pathPaymentStrictSend", true
	default:
		return "", false
	}
}

func routingForDestination(dest string, memoType string, memoValue string, opts ExtractAllRoutingFromTxOptions) RoutingResult {
	return ExtractRouting(RoutingInput{
		Destination:      dest,
		MemoType:         memoType,
		MemoValue:        memoValue,
		AllowHashRouting: opts.AllowHashRouting,
		MinSeverityLevel: opts.MinSeverityLevel,
	})
}

func memoFromXDR(m xdr.Memo) (string, string) {
	switch m.Type {
	case xdr.MemoTypeMemoId:
		if m.Id != nil {
			return "id", fmt.Sprintf("%d", uint64(*m.Id))
		}
	case xdr.MemoTypeMemoText:
		if m.Text != nil {
			return "text", string(*m.Text)
		}
	case xdr.MemoTypeMemoHash:
		if m.Hash != nil {
			b := [32]byte(*m.Hash)
			return "hash", hex.EncodeToString(b[:])
		}
	case xdr.MemoTypeMemoReturn:
		if m.RetHash != nil {
			b := [32]byte(*m.RetHash)
			return "return", hex.EncodeToString(b[:])
		}
	}
	return "none", ""
}

func opDestinationAndType(op xdr.Operation) (string, string, bool) {
	switch op.Body.Type {
	case xdr.OperationTypePayment:
		p := op.Body.MustPaymentOp()
		return p.Destination.Address(), "payment", true
	case xdr.OperationTypePathPaymentStrictReceive:
		p := op.Body.MustPathPaymentStrictReceiveOp()
		return p.Destination.Address(), "pathPaymentStrictReceive", true
	case xdr.OperationTypePathPaymentStrictSend:
		p := op.Body.MustPathPaymentStrictSendOp()
		return p.Destination.Address(), "pathPaymentStrictSend", true
	default:
		return "", "", false
	}
}

func extractFromEnvelopeXDR(xdrB64 string, opts ExtractAllRoutingFromTxOptions) ([]TxRoutingResult, error) {
	var env xdr.TransactionEnvelope
	if err := xdr.SafeUnmarshalBase64(strings.TrimSpace(xdrB64), &env); err != nil {
		return []TxRoutingResult{}, nil
	}
	var ops []xdr.Operation
	var memo xdr.Memo
	switch env.Type {
	case xdr.EnvelopeTypeEnvelopeTypeTx:
		v1 := env.MustV1()
		ops = v1.Tx.Operations
		memo = v1.Tx.Memo
	case xdr.EnvelopeTypeEnvelopeTypeTxV0:
		v0 := env.MustV0()
		ops = v0.Tx.Operations
		memo = v0.Tx.Memo
	case xdr.EnvelopeTypeEnvelopeTypeTxFeeBump:
		fb := env.MustFeeBump()
		inner := fb.Tx.InnerTx.MustV1()
		ops = inner.Tx.Operations
		memo = inner.Tx.Memo
	default:
		return []TxRoutingResult{}, nil
	}
	memoType, memoValue := memoFromXDR(memo)
	out := []TxRoutingResult{}
	for i, op := range ops {
		dest, opType, ok := opDestinationAndType(op)
		if !ok {
			continue
		}
		out = append(out, TxRoutingResult{
			OperationIndex: i,
			OperationType:  opType,
			Routing:        routingForDestination(dest, memoType, memoValue, opts),
		})
	}
	return out, nil
}

type HorizonTransaction struct {
	MemoType    string                   `json:"memo_type"`
	Memo        *string                  `json:"memo"`
	Operations  []map[string]interface{} `json:"operations"`
	EnvelopeXDR string                   `json:"envelope_xdr"`
}

func extractFromHorizonRecord(tx HorizonTransaction, opts ExtractAllRoutingFromTxOptions) []TxRoutingResult {
	out := []TxRoutingResult{}
	memoType := tx.MemoType
	memoValue := ""
	if tx.Memo != nil {
		memoValue = *tx.Memo
	}
	for i, op := range tx.Operations {
		rawType, _ := op["type"].(string)
		normType, ok := isPaymentOpType(rawType)
		if !ok {
			continue
		}
		dest, _ := op["destination"].(string)
		if dest == "" {
			dest, _ = op["to"].(string)
		}
		out = append(out, TxRoutingResult{
			OperationIndex: i,
			OperationType:  normType,
			Routing:        routingForDestination(dest, memoType, memoValue, opts),
		})
	}
	return out
}

// ExtractAllRoutingFromTx extracts routing for every payment operation in a transaction.
// input may be a base64 transaction envelope XDR string, a HorizonTransaction, or a map-like Horizon record.
func ExtractAllRoutingFromTx(input interface{}, opts ...ExtractAllRoutingFromTxOptions) ([]TxRoutingResult, error) {
	var o ExtractAllRoutingFromTxOptions
	if len(opts) > 0 {
		o = opts[0]
	}
	switch v := input.(type) {
	case string:
		return extractFromEnvelopeXDR(v, o)
	case HorizonTransaction:
		if len(v.Operations) > 0 {
			return extractFromHorizonRecord(v, o), nil
		}
		if strings.TrimSpace(v.EnvelopeXDR) != "" {
			return extractFromEnvelopeXDR(v.EnvelopeXDR, o)
		}
		return extractFromHorizonRecord(v, o), nil
	case map[string]interface{}:
		tx := HorizonTransaction{}
		if mt, ok := v["memo_type"].(string); ok {
			tx.MemoType = mt
		}
		if m, ok := v["memo"].(string); ok {
			tx.Memo = &m
		}
		if x, ok := v["envelope_xdr"].(string); ok {
			tx.EnvelopeXDR = x
		}
		if ops, ok := v["operations"].([]interface{}); ok {
			for _, op := range ops {
				if m, ok := op.(map[string]interface{}); ok {
					tx.Operations = append(tx.Operations, m)
				}
			}
		}
		if len(tx.Operations) > 0 {
			return extractFromHorizonRecord(tx, o), nil
		}
		if strings.TrimSpace(tx.EnvelopeXDR) != "" {
			return extractFromEnvelopeXDR(tx.EnvelopeXDR, o)
		}
		return []TxRoutingResult{}, nil
	default:
		return nil, fmt.Errorf("unsupported input type %T", input)
	}
}
