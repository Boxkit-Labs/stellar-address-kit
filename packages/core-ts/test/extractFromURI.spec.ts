import { describe, it, expect } from "vitest";
import { extractRoutingFromURI } from "../src/routing/extractFromURI";

const G = "GAYCUYT553C5LHVE2XPW5GMEJT4BXGM7AHMJWLAPZP53KJO7EIQADRSI";

describe("extractRoutingFromURI (SEP-0007)", () => {
  it("parses a valid web+stellar:pay URI", () => {
    const uri = `web+stellar:pay?destination=${G}&amount=10.5&asset_code=USDC&asset_issuer=GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN&memo=hello&memo_type=MEMO_TEXT`;
    const res = extractRoutingFromURI(uri);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.destination).toBe(G);
    expect(res.value.amount).toBe("10.5");
    expect(res.value.assetCode).toBe("USDC");
    expect(res.value.memo).toBe("hello");
    expect(res.value.memoType).toBe("MEMO_TEXT");
  });

  it("percent-decodes parameters safely", () => {
    const res = extractRoutingFromURI(`web+stellar:pay?destination=${G}&memo=hello%20world&memo_type=MEMO_TEXT`);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.memo).toBe("hello world");
  });

  it("converts base64 MEMO_HASH to 32-byte hex", () => {
    const bytes = Buffer.from(Array.from({ length: 32 }, (_, i) => i));
    const b64 = bytes.toString("base64");
    const res = extractRoutingFromURI(`web+stellar:pay?destination=${G}&memo_type=MEMO_HASH&memo=${encodeURIComponent(b64)}`);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.memo).toBe(bytes.toString("hex"));
  });

  it("converts base64 MEMO_RETURN to 32-byte hex", () => {
    const bytes = Buffer.alloc(32, 0xab);
    const b64 = bytes.toString("base64");
    const res = extractRoutingFromURI(`web+stellar:pay?destination=${G}&memo_type=MEMO_RETURN&memo=${encodeURIComponent(b64)}`);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.memo).toBe(bytes.toString("hex"));
  });

  it("accepts MEMO_HASH already provided as 32-byte hex", () => {
    const hex = "11".repeat(32);
    const res = extractRoutingFromURI(`web+stellar:pay?destination=${G}&memo_type=MEMO_HASH&memo=${hex}`);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.memo).toBe(hex);
  });

  it("rejects invalid MEMO_HASH encoding/length", () => {
    const res = extractRoutingFromURI(`web+stellar:pay?destination=${G}&memo_type=MEMO_HASH&memo=not-base64!!`);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe("INVALID_ENCODING");
  });

  it("rejects unsupported operations like tx", () => {
    const res = extractRoutingFromURI("web+stellar:tx?xdr=AAAA");
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe("UNSUPPORTED_OPERATION");
  });

  it("rejects non web+stellar scheme", () => {
    const res = extractRoutingFromURI("https://example.com/pay?destination=x");
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe("INVALID_URI");
  });

  it("rejects missing destination", () => {
    const res = extractRoutingFromURI("web+stellar:pay?amount=10");
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe("MISSING_DESTINATION");
  });

  it("rejects malformed percent-encoding", () => {
    const res = extractRoutingFromURI(`web+stellar:pay?destination=${G}&memo=%E0%A4%A`);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe("INVALID_ENCODING");
  });

  it("rejects invalid destination address", () => {
    const res = extractRoutingFromURI("web+stellar:pay?destination=NOT_AN_ADDRESS");
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe("INVALID_URI");
  });
});
