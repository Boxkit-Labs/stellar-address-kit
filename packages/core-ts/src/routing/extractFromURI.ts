import { parseStellarAddress } from "../address/parse";

export type URIRoutingErrorCode =
  | "INVALID_URI"
  | "UNSUPPORTED_OPERATION"
  | "MISSING_DESTINATION"
  | "INVALID_ENCODING";

export interface URIRoutingError {
  code: URIRoutingErrorCode;
  message: string;
}

export interface URIRoutingValue {
  destination: string;
  memo?: string;
  memoType?: string;
  amount?: string;
  assetCode?: string;
  assetIssuer?: string;
}

export type URIRoutingResult =
  | { ok: true; value: URIRoutingValue }
  | { ok: false; error: URIRoutingError };

const MEMO_HASH_BYTES = 32;
const HEX_RE = /^[0-9a-fA-F]+$/;

function err(code: URIRoutingErrorCode, message: string): URIRoutingResult {
  return { ok: false, error: { code, message } };
}

function safeDecodeURIComponent(value: string): string | null {
  try {
    return decodeURIComponent(value.replace(/\+/g, "%20"));
  } catch {
    return null;
  }
}

function decodeBase64ToBytes(input: string): Uint8Array | null {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/").trim();
  if (normalized === "" || /[^A-Za-z0-9+/=]/.test(normalized)) return null;
  const pad = normalized.length % 4;
  if (pad === 1) return null;
  const padded = normalized + (pad === 0 ? "" : "=".repeat(4 - pad));
  try {
    let binary: string;
    if (typeof globalThis.atob === "function") {
      binary = globalThis.atob(padded);
    } else {
      // eslint-disable-next-line no-undef
      binary = Buffer.from(padded, "base64").toString("binary");
    }
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = "";
  for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, "0");
  return hex;
}

function isHex32Bytes(value: string): boolean {
  return value.length === MEMO_HASH_BYTES * 2 && HEX_RE.test(value);
}

function normalizeMemoValue(
  memoType: string | undefined,
  memo: string | undefined,
): { ok: true; value?: string } | { ok: false; error: URIRoutingError } {
  if (memo === undefined) return { ok: true, value: undefined };
  if (memoType === undefined) return { ok: true, value: memo };
  const t = memoType.trim().toUpperCase();
  if (t !== "MEMO_HASH" && t !== "MEMO_RETURN") return { ok: true, value: memo };
  const trimmed = memo.trim();
  if (isHex32Bytes(trimmed)) return { ok: true, value: trimmed.toLowerCase() };
  const bytes = decodeBase64ToBytes(trimmed);
  if (!bytes || bytes.length !== MEMO_HASH_BYTES) {
    return { ok: false, error: { code: "INVALID_ENCODING", message: "MEMO_HASH/MEMO_RETURN must be 32 bytes encoded as hex or base64." } };
  }
  return { ok: true, value: bytesToHex(bytes) };
}

function parseQuery(raw: string): { ok: true; params: Map<string, string> } | { ok: false; error: URIRoutingError } {
  const params = new Map<string, string>();
  if (raw === "") return { ok: true, params };
  for (const part of raw.split("&")) {
    if (part === "") continue;
    const eq = part.indexOf("=");
    const rawKey = eq >= 0 ? part.slice(0, eq) : part;
    const rawValue = eq >= 0 ? part.slice(eq + 1) : "";
    const key = safeDecodeURIComponent(rawKey);
    const value = safeDecodeURIComponent(rawValue);
    if (key === null || value === null) {
      return { ok: false, error: { code: "INVALID_ENCODING", message: "URI contains invalid percent-encoding." } };
    }
    if (!params.has(key)) params.set(key, value);
  }
  return { ok: true, params };
}

/** Extract SEP-0007 web+stellar:pay routing fields without throwing. */
export function extractRoutingFromURI(uri: string): URIRoutingResult {
  if (typeof uri !== "string" || uri.trim() === "") {
    return err("INVALID_URI", "URI must be a non-empty string.");
  }
  const trimmed = uri.trim();
  const schemeMatch = /^web\+stellar:/i.exec(trimmed);
  if (!schemeMatch) return err("INVALID_URI", "URI must use the web+stellar: scheme.");
  const rest = trimmed.slice(schemeMatch[0].length);
  const qIdx = rest.indexOf("?");
  const operation = (qIdx >= 0 ? rest.slice(0, qIdx) : rest).replace(/^\/+/, "");
  const query = qIdx >= 0 ? rest.slice(qIdx + 1) : "";
  if (!operation) return err("INVALID_URI", "Missing web+stellar operation.");
  if (operation.toLowerCase() !== "pay") {
    return err("UNSUPPORTED_OPERATION", `Unsupported web+stellar operation '${operation}'. Only 'pay' is supported.`);
  }
  const parsed = parseQuery(query);
  if (!parsed.ok) return parsed;
  const params = parsed.params;
  const destination = params.get("destination");
  if (destination === undefined || destination.trim() === "") {
    return err("MISSING_DESTINATION", "Missing required 'destination' parameter.");
  }
  const destParsed = parseStellarAddress(destination);
  if (!destParsed.valid) {
    return err("INVALID_URI", `Invalid destination address: ${destParsed.error.code}.`);
  }
  const memoTypeRaw = params.get("memo_type");
  const memoRaw = params.get("memo");
  const memoNorm = normalizeMemoValue(memoTypeRaw, memoRaw);
  if (!memoNorm.ok) return memoNorm;
  const value: URIRoutingValue = { destination };
  if (memoNorm.value !== undefined) value.memo = memoNorm.value;
  if (memoTypeRaw !== undefined) value.memoType = memoTypeRaw;
  const amount = params.get("amount"); if (amount !== undefined) value.amount = amount;
  const assetCode = params.get("asset_code"); if (assetCode !== undefined) value.assetCode = assetCode;
  const assetIssuer = params.get("asset_issuer"); if (assetIssuer !== undefined) value.assetIssuer = assetIssuer;
  return { ok: true, value };
}
