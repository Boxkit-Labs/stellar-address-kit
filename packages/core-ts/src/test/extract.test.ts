/**
 * extractRouting() – structured Warning diagnostics test suite
 *
 * The Warning interface emits typed objects ({ code, severity, message })
 * rather than plain strings. This suite validates that each warning branch
 * in extract.ts injects the correct schema.
 *
 * Test categories
 * ───────────────
 *  1. MEMO_PRESENT_WITH_MUXED   – M-address + numeric memo-id conflict
 *  2. MEMO_IGNORED_FOR_MUXED    – M-address + non-routable memo type
 *  3. CONTRACT_SENDER_DETECTED  – C-address is rejected at the routing guard
 *  4. MEMO_ID_INVALID_FORMAT    – G-address + empty / non-numeric memo-id
 *  5. UNSUPPORTED_MEMO_TYPE      – G-address + unsupported memo type (hash/return/unknown)
 *  6. NON_CANONICAL_ROUTING_ID  – G-address + leading-zero memo-id
 *  7. Multi-warning              – leading-zero memo-id that exceeds uint64 max
 *                                  triggers NON_CANONICAL_ROUTING_ID +
 *                                  MEMO_ID_INVALID_FORMAT simultaneously
 */

import { describe, it, expect, beforeEach } from "vitest";
import { encodeMuxed } from "../muxed/encode";
import { extractRouting } from "../routing/extract";
import type { RoutingInput, RoutingResult } from "../routing/types";
import type { Warning } from "../address/types";

// ─── Test fixtures ────────────────────────────────────────────────────────────

// Well-known G-address from spec/vectors.json (muxed_encode cases).
const G_ADDRESS = "GAYCUYT553C5LHVE2XPW5GMEJT4BXGM7AHMJWLAPZP53KJO7EIQADRSI";
const ROUTING_ID = 42n;
const M_ADDRESS = encodeMuxed(G_ADDRESS, ROUTING_ID);

// Helper: build a complete RoutingInput with sensible defaults.
function input(
  destination: string,
  memoType = "none",
  memoValue: string | null = null
): RoutingInput {
  return { destination, memoType, memoValue, sourceAccount: null };
}

// ─── 1. MEMO_PRESENT_WITH_MUXED ───────────────────────────────────────────────

describe("MEMO_PRESENT_WITH_MUXED warning", () => {
  let result: RoutingResult;

  // Trigger: M-address destination + numeric memo-id supplied simultaneously.
  beforeEach(() => {
    result = extractRouting(input(M_ADDRESS, "id", "99999"));
  });

  it("emits exactly one warning", () => {
    expect(result.warnings).toHaveLength(1);
  });

  it("warning.code is MEMO_PRESENT_WITH_MUXED", () => {
    expect(result.warnings[0].code).toBe("MEMO_PRESENT_WITH_MUXED");
  });

  it("warning.severity is 'warn'", () => {
    expect(result.warnings[0].severity).toBe("warn");
  });

  it("warning.message is a non-empty string", () => {
    expect(typeof result.warnings[0].message).toBe("string");
    expect(result.warnings[0].message.length).toBeGreaterThan(0);
  });

  it("routing still resolves from the M-address (source is 'muxed')", () => {
    expect(result.routingSource).toBe("muxed");
    expect(result.destinationBaseAccount).toBe(G_ADDRESS);
  });
});

// ─── 2. MEMO_IGNORED_FOR_MUXED ────────────────────────────────────────────────

describe("MEMO_IGNORED_FOR_MUXED warning", () => {
  let result: RoutingResult;

  // Trigger: M-address destination + a non-numeric text memo.
  beforeEach(() => {
    result = extractRouting(input(M_ADDRESS, "text", "order-ref-abc"));
  });

  it("emits exactly one warning", () => {
    expect(result.warnings).toHaveLength(1);
  });

  it("warning.code is MEMO_IGNORED_FOR_MUXED", () => {
    expect(result.warnings[0].code).toBe("MEMO_IGNORED_FOR_MUXED");
  });

  it("warning.severity is 'info'", () => {
    expect(result.warnings[0].severity).toBe("info");
  });

  it("warning.message is a non-empty string", () => {
    expect(typeof result.warnings[0].message).toBe("string");
    expect(result.warnings[0].message.length).toBeGreaterThan(0);
  });

  it("routing ID still comes from the M-address", () => {
    expect(result.routingSource).toBe("muxed");
    expect(result.destinationBaseAccount).toBe(G_ADDRESS);
  });
});

// ─── 3. CONTRACT DESTINATION + CONTRACT_SENDER_DETECTED ───────────────────────
//
// When destination is a C-address, extractRouting never throws: it returns a
// structured result with an INVALID_DESTINATION warning (severity: error).
// When sourceAccount is a C-address, extractRouting returns a result with
// routingSource "none" and a CONTRACT_SENDER_DETECTED warning.

describe("CONTRACT_SENDER_DETECTED – C-address routing guard", () => {
  // A well-formed Stellar contract address (C-prefix).
  const C_ADDRESS = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

  it("returns INVALID_DESTINATION warning for a contract destination address", () => {
    const result = extractRouting(input(C_ADDRESS));
    expect(result.destinationBaseAccount).toBeNull();
    expect(result.routingId).toBeNull();
    expect(result.routingSource).toBe("none");
    expect(result.destinationError).toBeUndefined();
    expect(result.warnings).toEqual([
      {
        code: "INVALID_DESTINATION",
        severity: "error",
        message: "C address is not a valid destination",
        context: { destinationKind: "C" },
      },
    ]);
  });

  it("does not throw for a contract destination address", () => {
    expect(() => extractRouting(input(C_ADDRESS))).not.toThrow();
  });

  it("emits CONTRACT_SENDER_DETECTED warning and clears routing state when sourceAccount is a C-address", () => {
    const result = extractRouting({
      destination: G_ADDRESS,
      memoType: "id",
      memoValue: "100",
      sourceAccount: C_ADDRESS,
    });

    expect(result.destinationBaseAccount).toBeNull();
    expect(result.routingId).toBeNull();
    expect(result.routingSource).toBe("none");
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0].code).toBe("CONTRACT_SENDER_DETECTED");
    expect(result.warnings[0].severity).toBe("info");
    expect(result.warnings[0].message).toBe(
      "Contract source detected. Routing state cleared."
    );
  });

  it("preserves sanitization warning when sourceAccount is a C-address and destination required sanitization", () => {
    const result = extractRouting({
      destination: `  ${G_ADDRESS}  `,
      memoType: "id",
      memoValue: "100",
      sourceAccount: C_ADDRESS,
    });

    expect(result.destinationBaseAccount).toBeNull();
    expect(result.routingId).toBeNull();
    expect(result.routingSource).toBe("none");
    expect(result.warnings).toHaveLength(2);
    expect(result.warnings[0].code).toBe("SANITIZED_HIDDEN_CHARS");
    expect(result.warnings[1].code).toBe("CONTRACT_SENDER_DETECTED");
  });

  it("filters CONTRACT_SENDER_DETECTED warning if minSeverityLevel is warn or error", () => {
    const result = extractRouting({
      destination: G_ADDRESS,
      memoType: "id",
      memoValue: "100",
      sourceAccount: C_ADDRESS,
      minSeverityLevel: "warn",
    });

    expect(result.destinationBaseAccount).toBeNull();
    expect(result.routingId).toBeNull();
    expect(result.routingSource).toBe("none");
    expect(result.warnings).toHaveLength(0);
  });

  it("ignores invalid sourceAccount strings gracefully and proceeds with routing", () => {
    const result = extractRouting({
      destination: G_ADDRESS,
      memoType: "id",
      memoValue: "100",
      sourceAccount: "not-a-valid-stellar-address",
    });

    expect(result.destinationBaseAccount).toBe(G_ADDRESS);
    expect(result.routingId).toBe("100");
    expect(result.routingSource).toBe("memo");
  });
});


// ─── 4. MEMO_ID_INVALID_FORMAT ────────────────────────────────────────────────

describe("MEMO_ID_INVALID_FORMAT warning", () => {
  it("emits MEMO_ID_INVALID_FORMAT for an empty memo-id value", () => {
    const result = extractRouting(input(G_ADDRESS, "id", ""));
    const codes = result.warnings.map((w: Warning) => w.code);
    expect(codes).toContain("MEMO_ID_INVALID_FORMAT");
  });

  it("warning object has severity 'warn'", () => {
    const result = extractRouting(input(G_ADDRESS, "id", ""));
    const warning = result.warnings.find(
      (w: Warning) => w.code === "MEMO_ID_INVALID_FORMAT"
    );
    expect(warning).toBeDefined();
    expect(warning!.severity).toBe("warn");
    expect(typeof warning!.message).toBe("string");
  });

  it("emits MEMO_ID_INVALID_FORMAT for a non-numeric memo-id", () => {
    const result = extractRouting(input(G_ADDRESS, "id", "not-a-number"));
    const codes = result.warnings.map((w: Warning) => w.code);
    expect(codes).toContain("MEMO_ID_INVALID_FORMAT");
  });

  it("routing source falls back to 'none' when memo-id is invalid", () => {
    const result = extractRouting(input(G_ADDRESS, "id", ""));
    expect(result.routingSource).toBe("none");
    expect(result.routingId).toBeNull();
  });
});

// ─── 5. UNSUPPORTED_MEMO_TYPE ─────────────────────────────────────────────────

describe("UNSUPPORTED_MEMO_TYPE warning", () => {
  it.each(["hash", "return"] as const)(
    "emits UNSUPPORTED_MEMO_TYPE with context for memoType '%s'",
    (memoType) => {
      const result = extractRouting(input(G_ADDRESS, memoType, "abc123"));
      expect(result.warnings).toEqual([
        {
          code: "UNSUPPORTED_MEMO_TYPE",
          severity: "warn",
          message: `Memo type ${memoType} is not supported for routing.`,
          context: { memoType },
        },
      ]);
      expect(result.routingSource).toBe("none");
    }
  );

  it("reports an unrecognised memo type as context.memoType 'unknown'", () => {
    const result = extractRouting(input(G_ADDRESS, "weird", "abc123"));
    expect(result.warnings).toEqual([
      {
        code: "UNSUPPORTED_MEMO_TYPE",
        severity: "warn",
        message: "Unrecognized memo type: weird",
        context: { memoType: "unknown" },
      },
    ]);
  });

  it("keeps MEMO_TEXT_UNROUTABLE for a malformed hash when hash routing is enabled", () => {
    const result = extractRouting(input(G_ADDRESS, "hash", "abc123"), {
      allowHashRouting: true,
    });
    expect(result.warnings.map((w: Warning) => w.code)).toEqual([
      "MEMO_TEXT_UNROUTABLE",
    ]);
  });
});

// ─── 6. NON_CANONICAL_ROUTING_ID ─────────────────────────────────────────────

describe("NON_CANONICAL_ROUTING_ID warning", () => {
  // Trigger: G-address + memoType "id" with leading zeros (e.g. "007").
  let result: RoutingResult;

  beforeEach(() => {
    result = extractRouting(input(G_ADDRESS, "id", "007"));
  });

  it("emits exactly one warning", () => {
    expect(result.warnings).toHaveLength(1);
  });

  it("warning.code is NON_CANONICAL_ROUTING_ID", () => {
    expect(result.warnings[0].code).toBe("NON_CANONICAL_ROUTING_ID");
  });

  it("warning.severity is 'warn'", () => {
    expect(result.warnings[0].severity).toBe("warn");
  });

  it("warning carries normalization metadata with original and normalized values", () => {
    const w = result.warnings[0] as Extract<Warning, { normalization: unknown }>;
    expect(w.normalization.original).toBe("007");
    expect(w.normalization.normalized).toBe("7");
  });

  it("routingId is normalized to the canonical decimal form", () => {
    expect(result.routingId).toBe("7");
    expect(result.routingSource).toBe("memo");
  });
});

// ─── 7. Multi-warning: NON_CANONICAL_ROUTING_ID + MEMO_ID_INVALID_FORMAT ─────
//
// A memo-id value with leading zeros that also exceeds UINT64_MAX triggers
// TWO warnings at once:
//   1. NON_CANONICAL_ROUTING_ID  (from normalizeMemoTextId stripping leading zero)
//   2. MEMO_ID_INVALID_FORMAT    (because the stripped value exceeds uint64 max)

describe("multi-warning: NON_CANONICAL_ROUTING_ID + MEMO_ID_INVALID_FORMAT", () => {
  // "018446744073709551616" = leading zero + value one above UINT64_MAX
  const OVERFLOW_WITH_LEADING_ZERO = "018446744073709551616";
  let result: RoutingResult;

  beforeEach(() => {
    result = extractRouting(input(G_ADDRESS, "id", OVERFLOW_WITH_LEADING_ZERO));
  });

  it("emits exactly two warnings", () => {
    expect(result.warnings).toHaveLength(2);
  });

  it("first warning is NON_CANONICAL_ROUTING_ID", () => {
    expect(result.warnings[0].code).toBe("NON_CANONICAL_ROUTING_ID");
  });

  it("second warning is MEMO_ID_INVALID_FORMAT", () => {
    expect(result.warnings[1].code).toBe("MEMO_ID_INVALID_FORMAT");
  });

  it("both warnings have severity 'warn'", () => {
    for (const w of result.warnings) {
      expect(w.severity).toBe("warn");
    }
  });

  it("NON_CANONICAL_ROUTING_ID normalization metadata is correct", () => {
    const w = result.warnings[0] as Extract<Warning, { normalization: unknown }>;
    expect(w.normalization.original).toBe(OVERFLOW_WITH_LEADING_ZERO);
    expect(w.normalization.normalized).toBe("18446744073709551616");
  });

  it("routing falls back to 'none' because the value exceeds uint64 max", () => {
    expect(result.routingSource).toBe("none");
    expect(result.routingId).toBeNull();
  });

  it("all warning objects carry a non-empty message string", () => {
    for (const w of result.warnings) {
      expect(typeof w.message).toBe("string");
      expect(w.message.length).toBeGreaterThan(0);
    }
  });
});

// ─── 8. Destination sanitization ─────────────────────────────────────────────

describe("SANITIZED_HIDDEN_CHARS warning", () => {
  const expectedWarning = {
    code: "SANITIZED_HIDDEN_CHARS",
    severity: "info",
    message:
      "Destination was sanitized by removing hidden characters and surrounding whitespace.",
  } as const;

  it.each([
    ["C0 controls and surrounding whitespace", `\r\n \t${G_ADDRESS} \t\r\n`],
    [
      "zero-width, bidi, variation-selector, and BOM characters",
      `${G_ADDRESS.slice(0, 8)}\u200B${G_ADDRESS.slice(8, 20)}\u202E${G_ADDRESS.slice(20, 32)}\uFE0F${G_ADDRESS.slice(32)}\uFEFF`,
    ],
    [
      "supplementary variation selector",
      `${G_ADDRESS.slice(0, 28)}\u{E0100}${G_ADDRESS.slice(28)}`,
    ],
  ])("routes a pasted G-address containing %s", (_description, destination) => {
    const result = extractRouting(input(destination));

    expect(result.destinationBaseAccount).toBe(G_ADDRESS);
    expect(result.routingId).toBeNull();
    expect(result.routingSource).toBe("none");
    expect(result.warnings).toEqual([expectedWarning]);
  });

  it("sanitizes an M-address before decoding its base account and routing ID", () => {
    const destination = `\u2066${M_ADDRESS.slice(0, 16)}\0${M_ADDRESS.slice(16, 48)}\u200D${M_ADDRESS.slice(48)}\u2069`;
    const result = extractRouting(input(destination));

    expect(result.destinationBaseAccount).toBe(G_ADDRESS);
    expect(result.routingId).toBe(ROUTING_ID.toString());
    expect(result.routingSource).toBe("muxed");
    expect(result.warnings).toEqual([expectedWarning]);
  });

  it("honors minSeverityLevel while still routing the sanitized destination", () => {
    const result = extractRouting({
      ...input(`\u200B${G_ADDRESS}\r\n`),
      minSeverityLevel: "warn",
    });

    expect(result.destinationBaseAccount).toBe(G_ADDRESS);
    expect(result.warnings).toEqual([]);
  });

  it("does not warn when the destination was not modified", () => {
    const result = extractRouting(input(G_ADDRESS));
    expect(result.warnings).toEqual([]);
  });
});
