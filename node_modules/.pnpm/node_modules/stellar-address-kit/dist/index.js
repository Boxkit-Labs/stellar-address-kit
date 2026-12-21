"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var index_exports = {};
__export(index_exports, {
  AddressParseError: () => AddressParseError,
  DEFAULT_HORIZON_URL: () => DEFAULT_HORIZON_URL,
  ExtractFromTxError: () => ExtractFromTxError,
  ExtractRoutingError: () => ExtractRoutingError,
  FederationError: () => FederationError,
  MEMO_HASH_BYTES: () => MEMO_HASH_BYTES,
  MEMO_HASH_HEX_LENGTH: () => MEMO_HASH_HEX_LENGTH,
  MEMO_REQUIRED_DATA_KEYS: () => MEMO_REQUIRED_DATA_KEYS,
  MEMO_TEXT_MAX_BYTES: () => MEMO_TEXT_MAX_BYTES,
  MISSING_REQUIRED_MEMO_MESSAGE: () => MISSING_REQUIRED_MEMO_MESSAGE,
  MemoRequirementLookupError: () => MemoRequirementLookupError,
  WARNING_SEVERITIES: () => WARNING_SEVERITIES,
  WARNING_SEVERITY: () => WARNING_SEVERITY,
  decodeMuxed: () => decodeMuxed,
  detect: () => detect,
  encodeMuxed: () => encodeMuxed,
  extractAllRoutingFromTx: () => extractAllRoutingFromTx,
  extractRouting: () => extractRouting,
  extractRoutingAsync: () => extractRoutingAsync,
  extractRoutingFromTx: () => extractRoutingFromTx,
  fetchMemoRequirement: () => fetchMemoRequirement,
  filterWarningsBySeverity: () => filterWarningsBySeverity,
  isMemoRequiredFromAccountData: () => isMemoRequiredFromAccountData,
  normalizeMemoTextId: () => normalizeMemoTextId,
  parse: () => parse,
  parseFederationAddress: () => parseFederationAddress,
  resolveFederationAddress: () => resolveFederationAddress,
  routingIdAsBigInt: () => routingIdAsBigInt,
  severityRank: () => severityRank,
  validate: () => validate,
  validateMemo: () => validateMemo
});
module.exports = __toCommonJS(index_exports);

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

// src/address/detect.ts
var import_stellar_sdk = __toESM(require("@stellar/stellar-sdk"));
var { StrKey } = import_stellar_sdk.default;
var BASE32_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function decodeBase32(input) {
  const s = input.toUpperCase().replace(/=+$/, "");
  const byteCount = Math.floor(s.length * 5 / 8);
  const result = new Uint8Array(byteCount);
  let buffer = 0;
  let bitsLeft = 0;
  let byteIndex = 0;
  for (const ch of s) {
    const value = BASE32_CHARS.indexOf(ch);
    if (value === -1) throw new Error(`Invalid base32 character: ${ch}`);
    buffer = buffer << 5 | value;
    bitsLeft += 5;
    if (bitsLeft >= 8) {
      if (byteIndex < byteCount) {
        result[byteIndex++] = buffer >> bitsLeft - 8 & 255;
      }
      bitsLeft -= 8;
      buffer &= (1 << bitsLeft) - 1;
    }
  }
  return result;
}
function crc16(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      if (crc & 32768) {
        crc = crc << 1 ^ 4129;
      } else {
        crc <<= 1;
      }
      crc &= 65535;
    }
  }
  return crc;
}
function detect(address) {
  if (!address) return "invalid";
  const up = address.toUpperCase();
  if (StrKey.isValidEd25519PublicKey(up)) return "G";
  if (StrKey.isValidMed25519PublicKey(up)) return "M";
  if (StrKey.isValidContract(up)) return "C";
  try {
    const prefix = up[0];
    if (prefix === "M") {
      const decoded = decodeBase32(up);
      if (decoded.length === 43 && decoded[0] === 96) {
        const data = decoded.slice(0, decoded.length - 2);
        const checksum = decoded[decoded.length - 2] | decoded[decoded.length - 1] << 8;
        if (crc16(data) === checksum) {
          return "M";
        }
      }
    }
  } catch {
  }
  return "invalid";
}

// src/address/validate.ts
function validate(address, kind) {
  const detected = detect(address);
  if (detected === "invalid") return false;
  if (kind === void 0) return true;
  return detected === kind;
}

// src/muxed/decode.ts
var import_stellar_sdk2 = require("@stellar/stellar-sdk");
function decodeMuxed(mAddress) {
  const muxed = import_stellar_sdk2.MuxedAccount.fromAddress(mAddress, "0");
  return {
    baseG: muxed.baseAccount().accountId(),
    id: BigInt(muxed.id())
  };
}

// src/address/parse.ts
var BASE32_CHARS2 = /^[A-Z2-7]+$/;
var EXPECTED_LENGTH = {
  G: 56,
  C: 56,
  M: 69
};
function parse(address) {
  const up = address.toUpperCase();
  if (up.startsWith("S")) {
    throw new AddressParseError(
      "REJECTED_SEED_KEY",
      address,
      "Seed keys are not valid addresses"
    );
  }
  if (up.includes("*")) {
    throw new AddressParseError(
      "FEDERATION_ADDRESS_NOT_SUPPORTED",
      address,
      "Federation addresses are not supported"
    );
  }
  const prefix = up[0];
  if (prefix !== "G" && prefix !== "M" && prefix !== "C") {
    throw new AddressParseError("UNKNOWN_PREFIX", address, "Invalid address");
  }
  const expectedLength = EXPECTED_LENGTH[prefix];
  if (up.length !== expectedLength) {
    throw new AddressParseError(
      "INVALID_LENGTH",
      address,
      `Invalid address length: expected ${expectedLength} for ${prefix} addresses, got ${up.length}`
    );
  }
  if (!BASE32_CHARS2.test(up)) {
    throw new AddressParseError(
      "INVALID_BASE32",
      address,
      "Address contains invalid Base32 characters"
    );
  }
  const kind = detect(up);
  if (kind === "invalid") {
    throw new AddressParseError(
      "INVALID_CHECKSUM",
      address,
      "Invalid address checksum"
    );
  }
  const warnings = address !== up ? [
    {
      code: "NON_CANONICAL_ADDRESS",
      severity: "warn",
      message: "Address normalized to uppercase",
      normalization: { original: address, normalized: up }
    }
  ] : [];
  switch (kind) {
    case "G":
      return { kind: "G", address: up, warnings };
    case "C":
      return { kind: "C", address: up, warnings };
    case "M": {
      try {
        const decoded = decodeMuxed(up);
        return {
          kind: "M",
          address: up,
          baseG: decoded.baseG,
          muxedId: decoded.id,
          warnings
        };
      } catch (error) {
        if (error instanceof AddressParseError) {
          throw error;
        }
        throw new AddressParseError(
          "INVALID_CHECKSUM",
          address,
          "Invalid muxed address"
        );
      }
    }
  }
}

// src/address/types.ts
var WARNING_SEVERITIES = Object.freeze([
  "info",
  "warn",
  "error"
]);

// src/muxed/encode.ts
var import_stellar_sdk3 = require("@stellar/stellar-sdk");
var MAX_UINT64 = 18446744073709551615n;
function encodeMuxed(baseG, id) {
  if (typeof id !== "bigint") {
    throw new TypeError(`ID must be a bigint, received ${typeof id}`);
  }
  if (id < 0n || id > MAX_UINT64) {
    throw new RangeError(`ID is outside the uint64 range: 0 to ${MAX_UINT64}`);
  }
  if (!import_stellar_sdk3.StrKey.isValidEd25519PublicKey(baseG)) {
    throw new Error(`Invalid base G address (Ed25519 public key expected)`);
  }
  const pubkeyBytes = Buffer.from(import_stellar_sdk3.StrKey.decodeEd25519PublicKey(baseG));
  const idBytes = Buffer.alloc(8);
  idBytes.writeBigUInt64BE(id);
  return import_stellar_sdk3.StrKey.encodeMed25519PublicKey(Buffer.concat([pubkeyBytes, idBytes]));
}

// src/routing/memo.ts
var UINT64_MAX = BigInt("18446744073709551615");
var MEMO_TEXT_MAX_BYTES = 28;
var MEMO_HASH_BYTES = 32;
var MEMO_HASH_HEX_LENGTH = MEMO_HASH_BYTES * 2;
var utf8Encoder = new TextEncoder();
function validateMemo(value, type) {
  const byteLength = utf8Encoder.encode(value).length;
  switch (type) {
    case "text": {
      if (byteLength > MEMO_TEXT_MAX_BYTES) {
        return {
          valid: false,
          byteLength,
          maxLength: MEMO_TEXT_MAX_BYTES,
          lengthUnit: "bytes",
          error: {
            code: "MEMO_TEXT_TOO_LONG",
            message: `MEMO_TEXT cannot exceed ${MEMO_TEXT_MAX_BYTES} UTF-8 bytes (got ${byteLength}).`
          }
        };
      }
      return {
        valid: true,
        byteLength,
        maxLength: MEMO_TEXT_MAX_BYTES,
        lengthUnit: "bytes",
        error: null
      };
    }
    case "id": {
      const { normalized } = normalizeMemoTextId(value);
      if (normalized === null) {
        return {
          valid: false,
          byteLength,
          maxLength: null,
          lengthUnit: null,
          error: {
            code: "MEMO_ID_INVALID",
            message: "MEMO_ID must be an unsigned 64-bit integer."
          }
        };
      }
      return {
        valid: true,
        byteLength,
        maxLength: null,
        lengthUnit: null,
        error: null
      };
    }
    case "hash":
    case "return": {
      const label = type === "hash" ? "MEMO_HASH" : "MEMO_RETURN";
      const result = {
        byteLength,
        maxLength: MEMO_HASH_HEX_LENGTH,
        lengthUnit: "characters"
      };
      if (value.length !== MEMO_HASH_HEX_LENGTH) {
        return {
          ...result,
          valid: false,
          error: {
            code: "MEMO_HASH_INVALID",
            message: `${label} must be exactly ${MEMO_HASH_BYTES} bytes (${MEMO_HASH_HEX_LENGTH} hex characters).`
          }
        };
      }
      if (!/^[0-9a-fA-F]+$/.test(value)) {
        return {
          ...result,
          valid: false,
          error: {
            code: "MEMO_HASH_INVALID",
            message: `${label} must be a hexadecimal string.`
          }
        };
      }
      return { ...result, valid: true, error: null };
    }
    case "none": {
      return {
        valid: true,
        byteLength,
        maxLength: null,
        lengthUnit: null,
        error: null
      };
    }
  }
}
function normalizeMemoTextId(s) {
  const warnings = [];
  if (s.length === 0 || !/^\d+$/.test(s)) {
    return { normalized: null, warnings };
  }
  let normalized = s.replace(/^0+/, "");
  if (normalized === "") {
    normalized = "0";
  }
  if (normalized !== s) {
    warnings.push({
      code: "NON_CANONICAL_ROUTING_ID",
      severity: "warn",
      message: "Memo routing ID had leading zeros. Normalized to canonical decimal.",
      normalization: { original: s, normalized }
    });
  }
  try {
    const val = BigInt(normalized);
    if (val > UINT64_MAX) {
      return { normalized: null, warnings };
    }
  } catch {
    return { normalized: null, warnings };
  }
  return { normalized, warnings };
}

// src/routing/warnings.ts
var WARNING_MESSAGES = {
  INVALID_DESTINATION: "C address is not a valid destination",
  NON_CANONICAL_ADDRESS: "Address normalized to uppercase",
  SANITIZED_HIDDEN_CHARS: "Destination was sanitized by removing hidden characters and surrounding whitespace.",
  CONTRACT_SENDER_DETECTED: "Contract source detected. Routing state cleared."
};
var WARNING_SEVERITY = Object.freeze({
  SANITIZED_HIDDEN_CHARS: "info",
  CONTRACT_SENDER_DETECTED: "info",
  MEMO_IGNORED_FOR_MUXED: "info",
  NON_CANONICAL_ADDRESS: "warn",
  NON_CANONICAL_ROUTING_ID: "warn",
  MEMO_PRESENT_WITH_MUXED: "warn",
  MEMO_TEXT_UNROUTABLE: "warn",
  MEMO_ID_INVALID_FORMAT: "warn",
  UNSUPPORTED_MEMO_TYPE: "warn",
  INVALID_DESTINATION: "error",
  MISSING_REQUIRED_MEMO: "error"
});
var SEVERITY_RANK = {
  info: 0,
  warn: 1,
  error: 2
};
function severityRank(severity) {
  return severity != null && Object.prototype.hasOwnProperty.call(SEVERITY_RANK, severity) ? SEVERITY_RANK[severity] : 0;
}
function filterWarningsBySeverity(warnings, minSeverityLevel) {
  const threshold = severityRank(minSeverityLevel);
  if (threshold === 0) return [...warnings];
  return warnings.filter((w) => severityRank(w.severity) >= threshold);
}

// src/routing/extract.ts
var HIDDEN_OR_NON_PRINTABLE = /[\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/gu;
var HEX_HASH_REGEX = /^[0-9a-fA-F]{64}$/;
function sanitizeDestination(destination) {
  const sanitized = destination.replace(HIDDEN_OR_NON_PRINTABLE, "").trim();
  return { destination: sanitized, modified: sanitized !== destination };
}
function filterBySeverity(warnings, minSeverity) {
  return filterWarningsBySeverity(warnings, minSeverity);
}
var ExtractRoutingError = class _ExtractRoutingError extends Error {
  constructor(message) {
    super(message);
    this.name = "ExtractRoutingError";
    Object.setPrototypeOf(this, _ExtractRoutingError.prototype);
  }
};
function assertRoutableAddress(destination) {
  if (!destination || typeof destination !== "string") {
    throw new ExtractRoutingError(
      "Invalid input: destination must be a non-empty string."
    );
  }
  const prefix = destination[0]?.toUpperCase();
  if (prefix !== "G" && prefix !== "M") {
    throw new ExtractRoutingError(
      `Invalid destination: expected a G or M address, got "${destination}".`
    );
  }
}
function extractRouting(input, config) {
  const rawDestination = input?.destination;
  if (typeof rawDestination !== "string") {
    assertRoutableAddress(rawDestination);
  }
  const sanitized = sanitizeDestination(rawDestination);
  const destination = sanitized.destination;
  assertRoutableAddress(destination);
  const minSeverity = input.minSeverityLevel ?? "info";
  const sanitizationWarnings = sanitized.modified ? [
    {
      code: "SANITIZED_HIDDEN_CHARS",
      severity: "info",
      message: WARNING_MESSAGES.SANITIZED_HIDDEN_CHARS
    }
  ] : [];
  if (input.sourceAccount) {
    try {
      const source = parse(input.sourceAccount);
      if (source.kind === "C") {
        const warnings2 = [
          ...sanitizationWarnings,
          {
            code: "CONTRACT_SENDER_DETECTED",
            severity: "info",
            message: WARNING_MESSAGES.CONTRACT_SENDER_DETECTED
          }
        ];
        return {
          destinationBaseAccount: null,
          routingId: null,
          routingSource: "none",
          warnings: filterBySeverity(warnings2, minSeverity)
        };
      }
    } catch {
    }
  }
  let parsed;
  try {
    parsed = parse(destination);
  } catch (error) {
    if (error instanceof AddressParseError) {
      return {
        destinationBaseAccount: null,
        routingId: null,
        routingSource: "none",
        warnings: filterBySeverity(sanitizationWarnings, minSeverity),
        destinationError: {
          code: error.code,
          message: error.message
        }
      };
    }
    throw error;
  }
  if (parsed.kind === "invalid") {
    return {
      destinationBaseAccount: null,
      routingId: null,
      routingSource: "none",
      warnings: filterBySeverity(sanitizationWarnings, minSeverity)
    };
  }
  if (parsed.kind === "C") {
    const warnings2 = [
      ...sanitizationWarnings,
      ...parsed.warnings
    ];
    warnings2.push({
      code: "INVALID_DESTINATION",
      severity: "error",
      message: "C address is not a valid destination",
      context: {
        destinationKind: "C"
      }
    });
    return {
      destinationBaseAccount: null,
      routingId: null,
      routingSource: "none",
      warnings: filterBySeverity(warnings2, minSeverity)
    };
  }
  if (parsed.kind === "M") {
    const warnings2 = [
      ...sanitizationWarnings,
      ...parsed.warnings
    ];
    if (input.memoType === "id" || input.memoType === "text" && /^\d+$/.test(input.memoValue ?? "")) {
      warnings2.push({
        code: "MEMO_PRESENT_WITH_MUXED",
        severity: "warn",
        message: "Routing ID found in both M-address and Memo. M-address ID takes precedence."
      });
    } else if (input.memoType !== "none") {
      warnings2.push({
        code: "MEMO_IGNORED_FOR_MUXED",
        severity: "info",
        message: "Memo present with M-address. Any potential routing ID in memo is ignored."
      });
    }
    return {
      destinationBaseAccount: parsed.baseG,
      routingId: parsed.muxedId,
      routingSource: "muxed",
      warnings: filterBySeverity(warnings2, minSeverity)
    };
  }
  let routingId = null;
  let routingSource = "none";
  const warnings = [
    ...sanitizationWarnings,
    ...parsed.warnings
  ];
  if (input.memoType === "id") {
    const rawValue = input.memoValue ?? "";
    const norm = normalizeMemoTextId(rawValue);
    if (norm.normalized) {
      const parsedMemoId = BigInt(norm.normalized);
      routingId = parsedMemoId.toString();
      routingSource = "memo";
      warnings.push(...norm.warnings);
    } else {
      routingSource = "none";
      warnings.push(...norm.warnings);
      warnings.push({
        code: "MEMO_ID_INVALID_FORMAT",
        severity: "warn",
        message: "MEMO_ID was empty, non-numeric, or exceeded uint64 max."
      });
    }
  } else if (input.memoType === "text" && input.memoValue) {
    const norm = normalizeMemoTextId(input.memoValue);
    if (norm.normalized) {
      routingId = norm.normalized;
      routingSource = "memo";
      warnings.push(...norm.warnings);
    } else {
      warnings.push({
        code: "MEMO_TEXT_UNROUTABLE",
        severity: "warn",
        message: "MEMO_TEXT was not a valid numeric uint64."
      });
    }
  } else if (input.memoType === "hash" || input.memoType === "return") {
    const rawValue = (input.memoValue ?? "").trim();
    if (config?.allowHashRouting && HEX_HASH_REGEX.test(rawValue)) {
      routingId = rawValue.toLowerCase();
      routingSource = "memo";
    } else if (config?.allowHashRouting) {
      warnings.push({
        code: "MEMO_TEXT_UNROUTABLE",
        severity: "warn",
        message: `Memo type ${input.memoType} must be a 32-byte hex string for routing.`
      });
    } else {
      warnings.push({
        code: "UNSUPPORTED_MEMO_TYPE",
        severity: "warn",
        message: `Memo type ${input.memoType} is not supported for routing.`,
        context: { memoType: input.memoType }
      });
    }
  } else if (input.memoType !== "none") {
    warnings.push({
      code: "UNSUPPORTED_MEMO_TYPE",
      severity: "warn",
      message: `Unrecognized memo type: ${input.memoType}`,
      context: { memoType: "unknown" }
    });
  }
  return {
    destinationBaseAccount: parsed.address,
    routingId,
    routingSource,
    warnings: filterBySeverity(warnings, minSeverity)
  };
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
var import_stellar_sdk4 = require("@stellar/stellar-sdk");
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
  if (tx instanceof import_stellar_sdk4.Transaction || tx instanceof import_stellar_sdk4.FeeBumpTransaction) {
    decoded = tx;
  } else {
    const xdr = typeof tx === "string" ? tx : tx && typeof tx === "object" && typeof tx.envelope_xdr === "string" ? tx.envelope_xdr : null;
    if (xdr === null) {
      throw new ExtractFromTxError(
        "Unsupported transaction input: expected a Transaction, FeeBumpTransaction, XDR string, or Horizon record."
      );
    }
    try {
      decoded = import_stellar_sdk4.TransactionBuilder.fromXDR(xdr.trim(), networkPassphrase);
    } catch (error) {
      throw new ExtractFromTxError(
        `Invalid transaction XDR: ${error.message}`
      );
    }
  }
  return decoded instanceof import_stellar_sdk4.FeeBumpTransaction ? decoded.innerTransaction : decoded;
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
  const transaction = toTransaction(tx, options.networkPassphrase ?? import_stellar_sdk4.Networks.PUBLIC);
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
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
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
});
