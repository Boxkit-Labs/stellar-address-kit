import { describe, expect, it, vi } from "vitest";
import {
  FederationError,
  extractFederationServer,
  parseFederationAddress,
  resolveFederationAddress,
} from "./federation";

function response({
  ok = true,
  status = 200,
  json,
  text,
}: {
  ok?: boolean;
  status?: number;
  json?: unknown;
  text?: string;
}) {
  return {
    ok,
    status,
    json: async () => {
      if (json === undefined) throw new Error("no json");
      return json;
    },
    text: async () => {
      if (text !== undefined) return text;
      if (json !== undefined) return JSON.stringify(json);
      return "";
    },
  };
}

describe("parseFederationAddress", () => {
  it("parses and normalizes a federation address", () => {
    expect(parseFederationAddress("Alice*Stellar.ORG")).toEqual({
      name: "alice",
      domain: "stellar.org",
      address: "alice*stellar.org",
    });
  });

  it("rejects malformed addresses", () => {
    for (const input of ["", "alice", "*stellar.org", "alice*", "a*b*c.com", "alice@stellar.org"]) {
      expect(() => parseFederationAddress(input)).toThrowError(FederationError);
      try {
        parseFederationAddress(input);
      } catch (e) {
        expect((e as FederationError).code).toBe("INVALID_FEDERATION_ADDRESS");
      }
    }
  });

  it("rejects control characters and oversized payloads", () => {
    expect(() => parseFederationAddress("ali\nce*stellar.org")).toThrowError(
      expect.objectContaining({ code: "INVALID_FEDERATION_ADDRESS" })
    );
    expect(() => parseFederationAddress(`${"a".repeat(300)}*stellar.org`)).toThrowError(
      expect.objectContaining({ code: "INVALID_FEDERATION_ADDRESS" })
    );
  });

  it("rejects invalid domains and IP literals", () => {
    const badDomains = [
      "alice*127.0.0.1",
      "alice*[::1]",
      "alice*localhost",
      "alice*bad_domain.com",
      "alice*exa mple.com",
    ];
    for (const input of badDomains) {
      expect(() => parseFederationAddress(input)).toThrowError(FederationError);
      try {
        parseFederationAddress(input);
      } catch (e) {
        expect((e as FederationError).code).toBe("INVALID_FEDERATION_DOMAIN");
      }
    }
  });
});

describe("extractFederationServer", () => {
  it("extracts FEDERATION_SERVER from stellar.toml", () => {
    const toml = `# sample\nFEDERATION_SERVER = "https://api.stellar.org/federation"\n`;
    expect(extractFederationServer(toml)).toBe("https://api.stellar.org/federation");
  });

  it("returns null when missing", () => {
    expect(extractFederationServer("HORIZON_URL='https://horizon.stellar.org'\n")).toBeNull();
  });
});

describe("resolveFederationAddress", () => {
  const accountId = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

  it("resolves a federation address into a normalized RoutingInput", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url === "https://stellar.org/.well-known/stellar.toml") {
        return response({ text: 'FEDERATION_SERVER="https://fed.stellar.org/federation"\n' });
      }
      if (url === "https://fed.stellar.org/federation?q=alice%2Astellar.org&type=name") {
        return response({ json: { account_id: accountId, memo_type: "id", memo: "123" } });
      }
      throw new Error(`unexpected url ${url}`);
    });

    await expect(resolveFederationAddress("Alice*Stellar.org", { fetchImpl })).resolves.toEqual({
      accountId,
      memoType: "id",
      memo: "123",
    });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("supports responses without memo", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.includes("stellar.toml")) return response({ text: 'FEDERATION_SERVER="https://fed.example.com"\n' });
      return response({ json: { account_id: accountId } });
    });

    await expect(resolveFederationAddress("bob*stellar.org", { fetchImpl })).resolves.toEqual({ accountId });
  });

  it("fails when stellar.toml cannot be fetched", async () => {
    const fetchImpl = vi.fn(async () => response({ ok: false, status: 500, text: "nope" }));
    await expect(resolveFederationAddress("alice*stellar.org", { fetchImpl })).rejects.toMatchObject({
      code: "FEDERATION_TOML_FETCH_FAILED",
    });
  });

  it("fails when FEDERATION_SERVER is missing or invalid", async () => {
    const missing = vi.fn(async () => response({ text: "HORIZON_URL=\"https://horizon.stellar.org\"\n" }));
    await expect(resolveFederationAddress("alice*stellar.org", { fetchImpl: missing })).rejects.toMatchObject({
      code: "FEDERATION_SERVER_NOT_FOUND",
    });

    const insecure = vi.fn(async () => response({ text: 'FEDERATION_SERVER="http://fed.stellar.org"\n' }));
    await expect(resolveFederationAddress("alice*stellar.org", { fetchImpl: insecure })).rejects.toMatchObject({
      code: "FEDERATION_SERVER_NOT_FOUND",
    });
  });

  it("fails on lookup errors and not-found responses", async () => {
    const base = (json: unknown, status = 200, ok = status >= 200 && status < 300) =>
      vi.fn(async (url: string) => {
        if (url.includes("stellar.toml")) return response({ text: 'FEDERATION_SERVER="https://fed.stellar.org"\n' });
        return response({ json, status, ok });
      });

    await expect(resolveFederationAddress("alice*stellar.org", { fetchImpl: base({}, 404, false) })).rejects.toMatchObject({
      code: "FEDERATION_ACCOUNT_NOT_FOUND",
    });
    await expect(resolveFederationAddress("alice*stellar.org", { fetchImpl: base({}, 500, false) })).rejects.toMatchObject({
      code: "FEDERATION_LOOKUP_FAILED",
    });
  });

  it("validates returned account_id, memo_type, and memo", async () => {
    const make = (payload: unknown) =>
      vi.fn(async (url: string) => {
        if (url.includes("stellar.toml")) return response({ text: 'FEDERATION_SERVER="https://fed.stellar.org"\n' });
        return response({ json: payload });
      });

    await expect(resolveFederationAddress("alice*stellar.org", { fetchImpl: make({ account_id: "BAD" }) })).rejects.toMatchObject({
      code: "INVALID_FEDERATION_RESPONSE",
    });
    await expect(
      resolveFederationAddress("alice*stellar.org", { fetchImpl: make({ account_id: accountId, memo_type: "weird", memo: "x" }) })
    ).rejects.toMatchObject({ code: "INVALID_FEDERATION_RESPONSE" });
    await expect(
      resolveFederationAddress("alice*stellar.org", { fetchImpl: make({ account_id: accountId, memo_type: "id", memo: "abc" }) })
    ).rejects.toMatchObject({ code: "INVALID_FEDERATION_RESPONSE" });
    await expect(
      resolveFederationAddress("alice*stellar.org", { fetchImpl: make({ account_id: accountId, memo: "123" }) })
    ).rejects.toMatchObject({ code: "INVALID_FEDERATION_RESPONSE" });
  });

  it("enforces response size limits", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.includes("stellar.toml")) return response({ text: "FEDERATION_SERVER=\"https://fed.stellar.org\"\n" + "x".repeat(200) });
      return response({ json: { account_id: accountId } });
    });
    await expect(
      resolveFederationAddress("alice*stellar.org", { fetchImpl, maxResponseBytes: 64 })
    ).rejects.toMatchObject({ code: "FEDERATION_TOML_FETCH_FAILED" });
  });

  it("supports timeout via AbortError", async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: { signal?: AbortSignal }) => {
      return await new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    });

    await expect(resolveFederationAddress("alice*stellar.org", { fetchImpl, timeoutMs: 1 })).rejects.toMatchObject({
      code: "FEDERATION_LOOKUP_TIMEOUT",
    });
  });
});
