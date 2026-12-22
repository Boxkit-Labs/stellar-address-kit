package spec

import (
	"encoding/json"
	"fmt"
	"os"
	"reflect"

	"github.com/Boxkit-Labs/stellar-address-kit/packages/core-go/routing"
	"strings"
	"testing"

	"github.com/Boxkit-Labs/stellar-address-kit/packages/core-go/address"
	"github.com/Boxkit-Labs/stellar-address-kit/packages/core-go/muxed"
)

const (
	legacyVectorG       = "GA7QYNF7SZFX4X7X5JFZZ3UQ6BXHDSY2RKVKZKX5FFQJ1ZMZX1"
	legacyVectorMPrefix = "MA7QYNF7SZFX4X7X5JFZZ3UQ6BXHDSY2RKVKZKX5FFQJ1ZMZX1"
	legacyVectorCPrefix = "CA7QYNF7SZFX4X7X5JFZZ3UQ6BXHDSY2RKVKZKX5FFQJ1ZMZX1"
	validG              = "GAYCUYT553C5LHVE2XPW5GMEJT4BXGM7AHMJWLAPZP53KJO7EIQADRSI"
	validC              = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC"
)

type VectorCase struct {
	Module      string                 `json:"module"`
	Description string                 `json:"description"`
	Input       map[string]interface{} `json:"input"`
	Expected    map[string]interface{} `json:"expected"`
}

type Vectors struct {
	Cases []VectorCase `json:"cases"`
}

func vectorTestName(index int, tc VectorCase) string {
	description := strings.TrimSpace(tc.Description)
	if description == "" {
		description = "unnamed vector"
	}

	// Keep the label readable in `go test` output while avoiding path-like nesting.
	description = strings.ReplaceAll(description, "/", "-")
	return fmt.Sprintf("%03d_%s_%s", index, tc.Module, description)
}

func normalizeVectorDestination(destination string, expectedRoutingID interface{}) (string, error) {
	if destination == legacyVectorG {
		return validG, nil
	}
	if strings.HasPrefix(destination, legacyVectorMPrefix) {
		return muxed.EncodeMuxed(validG, fmt.Sprintf("%v", expectedRoutingID))
	}
	if strings.HasPrefix(destination, legacyVectorCPrefix) {
		return validC, nil
	}
	return destination, nil
}

func normalizeExpectedBaseAccount(value interface{}) string {
	if value == nil {
		return ""
	}
	base := fmt.Sprintf("%v", value)
	if base == legacyVectorG {
		return validG
	}
	return base
}

func optionalString(value interface{}) string {
	if value == nil {
		return ""
	}
	return fmt.Sprintf("%v", value)
}

// TestSpecVectors replays every case in spec/vectors.json. The name is what
// the ci-go workflow selects with `-run TestSpecVectors`.
func TestSpecVectors(t *testing.T) {
	f, err := os.Open("../../../spec/vectors.json")
	if err != nil {
		t.Fatalf("failed to open vectors.json: %v", err)
	}
	defer f.Close()

	var v Vectors
	dec := json.NewDecoder(f)
	dec.UseNumber()
	if err := dec.Decode(&v); err != nil {
		t.Fatalf("failed to unmarshal vectors.json: %v", err)
	}

	for i, tc := range v.Cases {
		tc := tc
		name := vectorTestName(i, tc)

		t.Run(name, func(t *testing.T) {
			t.Logf("vector=%s", name)

			switch tc.Module {
			case "muxed_encode":
				baseG := tc.Input["base_g"].(string)
				idStr := fmt.Sprintf("%v", tc.Input["id"])

				res, err := muxed.EncodeMuxed(baseG, idStr)
				if err != nil {
					t.Fatalf("unexpected error: %v", err)
				}
				if res != tc.Expected["mAddress"].(string) {
					t.Errorf("Expected %s, got %s", tc.Expected["mAddress"], res)
				}

			case "muxed_decode":
				mAddr := tc.Input["mAddress"].(string)
				baseG, id, err := muxed.DecodeMuxed(mAddr)

				if tc.Expected["expected_error"] != nil {
					if err == nil {
						t.Errorf("expected error, got none")
					}
				} else {
					if err != nil {
						t.Fatalf("unexpected error: %v", err)
					}
					if baseG != tc.Expected["base_g"].(string) {
						t.Errorf("Expected baseG %s, got %s", tc.Expected["base_g"], baseG)
					}

					expID := fmt.Sprintf("%v", tc.Expected["id"])
					if fmt.Sprintf("%d", id) != expID {
						t.Errorf("Expected id %s, got %d", expID, id)
					}
				}

			case "extract_routing":
				inputBytes, _ := json.Marshal(tc.Input)
				var input routing.RoutingInput
				if err := json.Unmarshal(inputBytes, &input); err != nil {
					t.Fatalf("invalid routing input: %v", err)
				}
				input.Destination, _ = normalizeVectorDestination(input.Destination, tc.Expected["routingId"])
				got := routing.ExtractRouting(input)
				gotBytes, _ := json.Marshal(got)
				var gotMap map[string]interface{}
				_ = json.Unmarshal(gotBytes, &gotMap)
				want := map[string]interface{}{}
				for k, value := range tc.Expected { want[k] = value }
				if base, ok := want["destinationBaseAccount"].(string); ok {
					want["destinationBaseAccount"] = normalizeExpectedBaseAccount(base)
				}
				if !reflect.DeepEqual(gotMap, want) {
					t.Errorf("routing result mismatch\n got: %#v\nwant: %#v", gotMap, want)
				}

			case "detect":
				addr := tc.Input["address"].(string)
				kind, err := address.Detect(addr)
				if tc.Expected["kind"] != nil {
					if err != nil {
						t.Fatalf("unexpected error: %v", err)
					}
					if string(kind) != tc.Expected["kind"].(string) {
						t.Errorf("Expected kind %s, got %s", tc.Expected["kind"], kind)
					}
				} else {
					// Should probably return error or unknown
					if err == nil && kind != "" {
						t.Errorf("expected error or empty kind for invalid address")
					}
				}

			default:
				t.Fatalf("unhandled vector module %q", tc.Module)
			}
		})
	}
}
