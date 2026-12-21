import {
  ExtractRoutingError,
  MEMO_HASH_BYTES,
  MEMO_HASH_HEX_LENGTH,
  MEMO_TEXT_MAX_BYTES,
  WARNING_SEVERITY,
  decodeMuxed,
  detect,
  extractRouting,
  filterWarningsBySeverity,
  normalizeMemoTextId,
  parse,
  severityRank,
  validateMemo
} from "./chunk-NWVVQ4XA.mjs";

// src/address/errors.ts
var AddressParseError = class _AddressParseError extends Error {
  code;
  input;
  constructor(code, input, message) {
    super(message);
    this.name = "AddressParseError";
    this.code = code;
    this.input = input;
    Object.setPrototypeOf(this, _AddressParseError.prototype);
  }
};

// src/address/validate.ts
function validate(address, kind) {
  const detected = detect(address);
  if (detected === "invalid") return false;
  if (kind === void 0) return true;
  return detected === kind;
}

// src/address/types.ts
var WARNING_SEVERITIES = Object.freeze([
  "info",
  "warn",
  "error"
]);

// src/muxed/encode.ts
import { StrKey } from "@stellar/stellar-sdk";
var MAX_UINT64 = 18446744073709551615n;
function encodeMuxed(baseG, id) {
  if (typeof id !== "bigint") {
    throw new TypeError(`ID must be a bigint, received ${typeof id}`);
  }
  if (id < 0n || id > MAX_UINT64) {
    throw new RangeError(`ID is outside the uint64 range: 0 to ${MAX_UINT64}`);
  }
  if (!StrKey.isValidEd25519PublicKey(baseG)) {
    throw new Error(`Invalid base G address (Ed25519 public key expected)`);
  }
  const pubkeyBytes = Buffer.from(StrKey.decodeEd25519PublicKey(baseG));
  const idBytes = Buffer.alloc(8);
  idBytes.writeBigUInt64BE(id);
  return StrKey.encodeMed25519PublicKey(Buffer.concat([pubkeyBytes, idBytes]));
}

// src/routing/types.ts
function routingIdAsBigInt(routingId) {
  if (routingId === null) {
    return null;
  }
  return typeof routingId === "bigint" ? routingId : BigInt(routingId);
}

// src/routing/memoRequirement.ts
var MEMO_REQUIRED_DATA_KEYS = [
  "config.memo_required",
  "config.requiring_memo"
];
var MISSING_REQUIRED_MEMO_MESSAGE = "Destination account requires a memo (SEP-0029), but no routing ID was provided.";
var DEFAULT_HORIZON_URL = "https://horizon.stellar.org";
var DEFAULT_TIMEOUT_MS = 1e4;
var SEVERITY_ORDER = {
  info: 0,
  warn: 1,
  error: 2
};
var MemoRequirementLookupError = class _MemoRequirementLookupError extends Error {
  status;
  constructor(message, status) {
    super(message);
    this.name = "MemoRequirementLookupError";
    this.status = status;
    Object.setPrototypeOf(this, _MemoRequirementLookupError.prototype);
  }
};
function decodeBase64(value) {
  try {
    if (typeof globalThis.atob === "function") return globalThis.atob(value);
    return Buffer.from(value, "base64").toString("latin1");
  } catch {
    return null;
  }
}
function isTruthyFlag(decoded) {
  if (decoded === null) return false;
  const v = decoded.trim().toLowerCase();
  return v === "1" || v === "true";
}
function isMemoRequiredFromAccountData(data) {
  if (!data || typeof data !== "object") return false;
  const record = data;
  return MEMO_REQUIRED_DATA_KEYS.some((key) => {
    const raw = record[key];
    return typeof raw === "string" && isTruthyFlag(decodeBase64(raw));
  });
}
async function fetchMemoRequirement(accountId, options = {}) {
  const fetchImpl = options.fetch ?? (typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : void 0);
  if (!fetchImpl) {
    throw new MemoRequirementLookupError(
      "No fetch implementation available; pass options.fetch."
    );
  }
  const base = (options.horizonUrl ?? DEFAULT_HORIZON_URL).replace(/\/+$/, "");
  const url = `${base}/accounts/${encodeURIComponent(accountId)}`;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener("abort", onAbort, { once: true });
  }
  const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : void 0;
  try {
    let response;
    try {
      response = await fetchImpl(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" }
      });
    } catch (error) {
      throw new MemoRequirementLookupError(
        `Horizon request failed: ${error?.message ?? String(error)}`
      );
    }
    if (response.status === 404) return false;
    if (!response.ok) {
      throw new MemoRequirementLookupError(
        `Horizon responded with HTTP ${response.status}`,
        response.status
      );
    }
    let body;
    try {
      body = await response.json();
    } catch {
      throw new MemoRequirementLookupError(
        "Horizon response was not valid JSON",
        response.status
      );
    }
    const data = body && typeof body === "object" ? body.data : void 0;
    return isMemoRequiredFromAccountData(data);
  } finally {
    if (timer !== void 0) clearTimeout(timer);
    options.signal?.removeEventListener("abort", onAbort);
  }
}
async function extractRoutingAsync(input, options = {}) {
  const result = extractRouting(input, {
    allowHashRouting: options.allowHashRouting
  });
  if (result.destinationBaseAccount === null || result.routingId !== null || result.destinationError !== void 0) {
    return result;
  }
  const lookup = options.fetchMemoRequirement ?? ((accountId) => fetchMemoRequirement(accountId, options));
  let required;
  try {
    required = await lookup(result.destinationBaseAccount);
  } catch {
    return result;
  }
  if (!required) return result;
  const minSeverity = input.minSeverityLevel ?? "info";
  const warning = {
    code: "MISSING_REQUIRED_MEMO",
    severity: "error",
    message: MISSING_REQUIRED_MEMO_MESSAGE
  };
  return {
    ...result,
    warnings: SEVERITY_ORDER[warning.severity] >= SEVERITY_ORDER[minSeverity] ? [...result.warnings, warning] : result.warnings
  };
}

// src/routing/federation.ts
var FederationError = class _FederationError extends Error {
  code;
  input;
  constructor(code, input, message) {
    super(message);
    this.name = "FederationError";
    this.code = code;
    this.input = input;
    Object.setPrototypeOf(this, _FederationError.prototype);
  }
};
var DEFAULT_TIMEOUT_MS2 = 1e4;
var MAX_BODY_BYTES = 100 * 1024;
var MAX_ADDRESS_LENGTH = 320;
var MAX_NAME_LENGTH = 64;
var DOMAIN_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
var MEMO_TYPES = /* @__PURE__ */ new Set(["text", "id", "hash"]);
function parseFederationAddress(address) {
  const fail = (reason) => {
    throw new FederationError(
      "INVALID_FEDERATION_ADDRESS",
      String(address),
      `Invalid federation address: ${reason}.`
    );
  };
  if (typeof address !== "string" || address.length === 0) {
    return fail("address must be a non-empty string");
  }
  if (address.length > MAX_ADDRESS_LENGTH) {
    return fail("address is too long");
  }
  const parts = address.split("*");
  if (parts.length !== 2) {
    return fail("expected exactly one '*' in the form name*domain.tld");
  }
  const [name, rawDomain] = parts;
  if (name.length === 0 || name.length > MAX_NAME_LENGTH) {
    return fail(`name must be 1-${MAX_NAME_LENGTH} characters`);
  }
  if (/[\s>\u0000-\u001f\u007f]/u.test(name)) {
    return fail("name contains whitespace, control characters or '>'");
  }
  if (rawDomain.length === 0 || /[\s/\\?#@:]/u.test(rawDomain)) {
    return fail("domain must be a plain hostname");
  }
  let domain;
  try {
    domain = new URL(`https://${rawDomain}`).hostname.toLowerCase();
  } catch {
    return fail("domain is not a valid hostname");
  }
  if (domain.endsWith(".")) {
    domain = domain.slice(0, -1);
  }
  const labels = domain.split(".");
  if (domain.length > 253 || labels.length < 2 || !labels.every((label) => DOMAIN_LABEL.test(label))) {
    return fail("domain must be a valid hostname such as example.com");
  }
  if (/^\d+$/.test(labels[labels.length - 1])) {
    return fail("domain must not be an IP address");
  }
  return { name, domain };
}
function readFederationServer(toml) {
  for (const rawLine of toml.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === "" || line.startsWith("#")) {
      continue;
    }
    if (line.startsWith("[")) {
      return null;
    }
    const match = /^FEDERATION_SERVER\s*=\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)')\s*(?:#.*)?$/.exec(
      line
    );
    if (match) {
      const value = match[1] !== void 0 ? match[1].replace(/\\(.)/g, "$1") : match[2];
      return value.trim() === "" ? null : value.trim();
    }
  }
  return null;
}
function toFederationServerUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username !== "" || url.password !== "") {
    return null;
  }
  const host = url.hostname;
  if (host === "localhost" || host.endsWith(".localhost") || host.includes(":") || // IPv6 literal
  /^\d+(?:\.\d+){3}$/.test(host)) {
    return null;
  }
  return url;
}
async function fetchText(fetchImpl, url, timeoutMs, accept) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      signal: controller.signal,
      headers: { Accept: accept },
      // Never follow redirects: they could bounce us to internal hosts.
      redirect: "error"
    });
    if (!res.ok) {
      return { status: res.status, ok: false, body: "" };
    }
    const declared = res.headers?.get("content-length");
    if (declared && /^\d+$/.test(declared) && parseInt(declared, 10) > MAX_BODY_BYTES) {
      throw new Error("response body too large");
    }
    const body = await res.text();
    if (body.length > MAX_BODY_BYTES) {
      throw new Error("response body too large");
    }
    return { status: res.status, ok: true, body };
  } finally {
    clearTimeout(timer);
  }
}
function base64ToHex(value) {
  if (!/^[A-Za-z0-9+/]{43}=$/.test(value)) {
    return null;
  }
  try {
    const bin = atob(value);
    let hex = "";
    for (let i = 0; i < bin.length; i++) {
      hex += bin.charCodeAt(i).toString(16).padStart(2, "0");
    }
    return hex;
  } catch {
    return null;
  }
}
async function resolveFederationAddress(address, options = {}) {
  const { domain } = parseFederationAddress(address);
  const fetchImpl = options.fetchImpl ?? (typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : void 0);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS2;
  if (!fetchImpl) {
    throw new FederationError(
      "STELLAR_TOML_FETCH_FAILED",
      address,
      "No fetch implementation available; provide options.fetchImpl."
    );
  }
  const tomlUrl = `https://${domain}/.well-known/stellar.toml`;
  let toml;
  try {
    const res = await fetchText(fetchImpl, tomlUrl, timeoutMs, "text/plain");
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    toml = res.body;
  } catch (err) {
    throw new FederationError(
      "STELLAR_TOML_FETCH_FAILED",
      address,
      `Failed to fetch ${tomlUrl}: ${err instanceof Error ? err.message : String(err)}.`
    );
  }
  const serverRaw = readFederationServer(toml);
  const serverUrl = serverRaw === null ? null : toFederationServerUrl(serverRaw);
  if (serverUrl === null) {
    throw new FederationError(
      "FEDERATION_SERVER_NOT_FOUND",
      address,
      `${tomlUrl} does not declare a usable https FEDERATION_SERVER.`
    );
  }
  serverUrl.searchParams.set("q", address);
  serverUrl.searchParams.set("type", "name");
  let payload;
  try {
    const res = await fetchText(
      fetchImpl,
      serverUrl.toString(),
      timeoutMs,
      "application/json"
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    payload = res.body;
  } catch (err) {
    throw new FederationError(
      "FEDERATION_LOOKUP_FAILED",
      address,
      `Federation lookup for ${address} failed: ${err instanceof Error ? err.message : String(err)}.`
    );
  }
  const invalid = (reason) => {
    throw new FederationError(
      "INVALID_FEDERATION_RESPONSE",
      address,
      `Invalid federation response: ${reason}.`
    );
  };
  let json;
  try {
    json = JSON.parse(payload);
  } catch {
    return invalid("body is not valid JSON");
  }
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    return invalid("body is not a JSON object");
  }
  const body = json;
  const accountId = body.account_id;
  if (typeof accountId !== "string") {
    return invalid("account_id is missing or not a string");
  }
  const kind = detect(accountId);
  if (kind !== "G" && kind !== "M") {
    return invalid("account_id is not a valid G or M address");
  }
  if (body.stellar_address !== void 0 && (typeof body.stellar_address !== "string" || body.stellar_address.toLowerCase() !== address.toLowerCase())) {
    return invalid("stellar_address does not match the queried address");
  }
  const memoType = body.memo_type;
  const memo = body.memo;
  let outType = "none";
  let outValue = null;
  if (memoType === void 0 || memoType === null) {
    if (memo !== void 0 && memo !== null) {
      return invalid("memo present without memo_type");
    }
  } else {
    if (typeof memoType !== "string" || !MEMO_TYPES.has(memoType)) {
      return invalid("memo_type must be one of text, id, hash");
    }
    if (typeof memo !== "string" || memo === "") {
      return invalid("memo must be a non-empty string when memo_type is set");
    }
    if (memoType === "hash") {
      const hex = base64ToHex(memo);
      if (hex === null) {
        return invalid("hash memo must be a base64-encoded 32-byte value");
      }
      outValue = hex;
    } else if (memoType === "id") {
      const { normalized } = normalizeMemoTextId(memo);
      if (normalized === null) {
        return invalid("id memo must be an unsigned 64-bit integer");
      }
      outValue = normalized;
    } else {
      outValue = memo;
    }
    const check = validateMemo(outValue, memoType);
    if (!check.valid) {
      return invalid(check.error?.message ?? "memo failed validation");
    }
    outType = memoType;
  }
  return {
    destination: accountId.toUpperCase(),
    memoType: outType,
    memoValue: outValue,
    sourceAccount: null
  };
}

// src/routing/extractFromTx.ts
import {
  FeeBumpTransaction,
  Networks,
  Transaction,
  TransactionBuilder
} from "@stellar/stellar-sdk";
var PAYMENT_OPERATION_TYPES = /* @__PURE__ */ new Set([
  "payment",
  "pathPaymentStrictReceive",
  "pathPaymentStrictSend"
]);
var ExtractFromTxError = class _ExtractFromTxError extends Error {
  constructor(message) {
    super(message);
    this.name = "ExtractFromTxError";
    Object.setPrototypeOf(this, _ExtractFromTxError.prototype);
  }
};
function toTransaction(tx, networkPassphrase) {
  let decoded;
  if (tx instanceof Transaction || tx instanceof FeeBumpTransaction) {
    decoded = tx;
  } else {
    const xdr = typeof tx === "string" ? tx : tx && typeof tx === "object" && typeof tx.envelope_xdr === "string" ? tx.envelope_xdr : null;
    if (xdr === null) {
      throw new ExtractFromTxError(
        "Unsupported transaction input: expected a Transaction, FeeBumpTransaction, XDR string, or Horizon record."
      );
    }
    try {
      decoded = TransactionBuilder.fromXDR(xdr.trim(), networkPassphrase);
    } catch (error) {
      throw new ExtractFromTxError(
        `Invalid transaction XDR: ${error.message}`
      );
    }
  }
  return decoded instanceof FeeBumpTransaction ? decoded.innerTransaction : decoded;
}
var utf8Decoder = new TextDecoder("utf-8");
function bytesToHex(bytes) {
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}
function memoFields(tx) {
  const memo = tx.memo;
  const value = memo.value;
  switch (memo.type) {
    case "id":
      return { memoType: "id", memoValue: String(value) };
    case "text":
      return {
        memoType: "text",
        memoValue: typeof value === "string" ? value : utf8Decoder.decode(value)
      };
    case "hash":
    case "return":
      return {
        memoType: memo.type,
        memoValue: bytesToHex(value)
      };
    default:
      return { memoType: "none", memoValue: null };
  }
}
function extractAllRoutingFromTx(tx, options = {}) {
  const transaction = toTransaction(tx, options.networkPassphrase ?? Networks.PUBLIC);
  const { memoType, memoValue } = memoFields(transaction);
  const results = [];
  transaction.operations.forEach((op, index) => {
    if (!PAYMENT_OPERATION_TYPES.has(op.type)) return;
    const destination = op.destination;
    results.push({
      operationIndex: index,
      operationType: op.type,
      routing: extractRouting(
        {
          destination,
          memoType,
          memoValue,
          sourceAccount: op.source ?? transaction.source ?? null,
          minSeverityLevel: options.minSeverityLevel
        },
        { allowHashRouting: options.allowHashRouting }
      )
    });
  });
  return results;
}
function extractRoutingFromTx(tx, options = {}) {
  return extractAllRoutingFromTx(tx, options)[0] ?? null;
}
export {
  AddressParseError,
  DEFAULT_HORIZON_URL,
  ExtractFromTxError,
  ExtractRoutingError,
  FederationError,
  MEMO_HASH_BYTES,
  MEMO_HASH_HEX_LENGTH,
  MEMO_REQUIRED_DATA_KEYS,
  MEMO_TEXT_MAX_BYTES,
  MISSING_REQUIRED_MEMO_MESSAGE,
  MemoRequirementLookupError,
  WARNING_SEVERITIES,
  WARNING_SEVERITY,
  decodeMuxed,
  detect,
  encodeMuxed,
  extractAllRoutingFromTx,
  extractRouting,
  extractRoutingAsync,
  extractRoutingFromTx,
  fetchMemoRequirement,
  filterWarningsBySeverity,
  isMemoRequiredFromAccountData,
  normalizeMemoTextId,
  parse,
  parseFederationAddress,
  resolveFederationAddress,
  routingIdAsBigInt,
  severityRank,
  validate,
  validateMemo
};
