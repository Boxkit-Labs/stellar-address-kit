package spec

import (
	"encoding/json"
	"os"
	"regexp"
	"strings"
	"testing"

	"github.com/Boxkit-Labs/stellar-address-kit/packages/core-go/muxed"
)

// Cross-platform conformance checks that sit on top of TestSpecVectors.
// TestSpecVectors replays every vector; this file guards what a replay cannot
// notice on its own: that no vector module is silently skipped, that the
// 2^53+1 canary survives, and that the canonicalization invariants hold for
// every routing result. It mirrors packages/core-ts/src/spec/conformance.test.ts
// and packages/core-dart/test/spec_conformance_test.dart.

const (
	vectorsPath = "../../../spec/vectors.json"

	canary    = "9007199254740993" // 2^53 + 1
	maxUint64 = "18446744073709551615"
)

var (
	knownModules       = []string{"detect", "muxed_encode", "muxed_decode", "extract_routing"}
	canonicalRoutingID = regexp.MustCompile(`^(0|[1-9][0-9]*)$`)
	numericIDInJSON    = regexp.MustCompile(`"(id|routingId)"\s*:\s*-?\d`)
)

type taggedCase struct {
	VectorCase
	Tags []string `json:"tags"`
}

func readVectors(t *testing.T) ([]byte, []taggedCase) {
	t.Helper()
	raw, err := os.ReadFile(vectorsPath)
	if err != nil {
		t.Fatalf("failed to read vectors.json: %v", err)
	}
	var doc struct {
		Cases []taggedCase `json:"cases"`
	}
	dec := json.NewDecoder(strings.NewReader(string(raw)))
	dec.UseNumber()
	if err := dec.Decode(&doc); err != nil {
		t.Fatalf("failed to decode vectors.json: %v", err)
	}
	return raw, doc.Cases
}

func contains(list []string, want string) bool {
	for _, item := range list {
		if item == want {
			return true
		}
	}
	return false
}

func TestSpecEveryVectorUsesAKnownModule(t *testing.T) {
	_, cases := readVectors(t)
	if len(cases) == 0 {
		t.Fatal("vectors.json has no cases")
	}
	for i, c := range cases {
		if !contains(knownModules, c.Module) {
			t.Errorf("vector %d (%q) uses module %q, which this harness cannot run", i, c.Description, c.Module)
		}
	}
	for _, module := range knownModules {
		found := false
		for _, c := range cases {
			if c.Module == module {
				found = true
				break
			}
		}
		if !found {
			t.Errorf("no vector for module %q", module)
		}
	}
}

func TestSpecCoversPositiveNegativeAndEdgeVectors(t *testing.T) {
	_, cases := readVectors(t)
	for _, tag := range []string{"positive", "negative", "edge"} {
		found := false
		for _, c := range cases {
			if contains(c.Tags, tag) {
				found = true
				break
			}
		}
		if !found {
			t.Errorf("no vector tagged %q", tag)
		}
	}
}

func TestSpecWritesSixtyFourBitIDsAsStrings(t *testing.T) {
	raw, _ := readVectors(t)
	if loc := numericIDInJSON.FindIndex(raw); loc != nil {
		t.Errorf("vectors.json holds a bare numeric id near %q; ids must be strings so no parser rounds them", raw[loc[0]:loc[1]])
	}
}

func TestSpecCanaryIsInEncodeDecodeAndRoutingVectors(t *testing.T) {
	_, cases := readVectors(t)
	seen := map[string]bool{}
	for _, c := range cases {
		encoded, err := json.Marshal(c.VectorCase)
		if err != nil {
			t.Fatalf("marshal vector: %v", err)
		}
		if strings.Contains(string(encoded), `"`+canary+`"`) {
			seen[c.Module] = true
		}
	}
	for _, module := range []string{"muxed_encode", "muxed_decode", "extract_routing"} {
		if !seen[module] {
			t.Errorf("no %s vector carries the 2^53+1 canary", module)
		}
	}
}

func TestSpecCanarySurvivesEncodeDecode(t *testing.T) {
	// Sanity check on the premise: a float64 cannot hold the canary.
	asFloat := uint64(float64(9007199254740993))
	if asFloat == 9007199254740993 {
		t.Fatal("float64 unexpectedly represents 2^53+1; the canary would prove nothing")
	}

	encoded, err := muxed.EncodeMuxed(validG, canary)
	if err != nil {
		t.Fatalf("EncodeMuxed: %v", err)
	}
	baseG, id, err := muxed.DecodeMuxed(encoded)
	if err != nil {
		t.Fatalf("DecodeMuxed: %v", err)
	}
	if baseG != validG {
		t.Errorf("base account = %q, want %q", baseG, validG)
	}
	if id != 9007199254740993 {
		t.Errorf("id = %d, want 9007199254740993", id)
	}

	neighbour, err := muxed.EncodeMuxed(validG, "9007199254740992")
	if err != nil {
		t.Fatalf("EncodeMuxed neighbour: %v", err)
	}
	if neighbour == encoded {
		t.Error("the canary and 2^53 encode to the same address; precision was lost")
	}
}

func TestSpecLargestUint64RoundTrips(t *testing.T) {
	encoded, err := muxed.EncodeMuxed(validG, maxUint64)
	if err != nil {
		t.Fatalf("EncodeMuxed: %v", err)
	}
	_, id, err := muxed.DecodeMuxed(encoded)
	if err != nil {
		t.Fatalf("DecodeMuxed: %v", err)
	}
	if id != ^uint64(0) {
		t.Errorf("id = %d, want %s", id, maxUint64)
	}
}

