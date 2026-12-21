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
  MEMO_HASH_BYTES: () => MEMO_HASH_BYTES,
  MEMO_HASH_HEX_LENGTH: () => MEMO_HASH_HEX_LENGTH,
  MEMO_REQUIRED_DATA_KEYS: () => MEMO_REQUIRED_DATA_KEYS,
  MEMO_TEXT_MAX_BYTES: () => MEMO_TEXT_MAX_BYTES,
  MemoRequirementLookupError: () => MemoRequirementLookupError,
  decodeMuxed: () => decodeMuxed,
  detect: () => detect,
  encodeMuxed: () => encodeMuxed,
  fetchMemoRequirement: () => fetchMemoRequirement,
  isMemoRequiredFromAccountData: () => isMemoRequiredFromAccountData,
  normalizeMemoTextId: () => normalizeMemoTextId,
  parse: () => parse,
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
  switch (kind) {
    case "G":
      return { kind: "G", address: up };
    case "C":
      return { kind: "C", address: up };
    case "M": {
      try {
        const decoded = decodeMuxed(up);
        return {
          kind: "M",
          address: up,
          baseG: decoded.baseG,
          muxedId: decoded.id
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
  if (s.length === 0 || !/^\d+$/.test(s)) {
    return { normalized: null };
  }
  let normalized = s.replace(/^0+/, "");
  if (normalized === "") {
    normalized = "0";
  }
  try {
    const val = BigInt(normalized);
    if (val > UINT64_MAX) {
      return { normalized: null };
    }
  } catch {
    return { normalized: null };
  }
  return { normalized };
}

// src/routing/memoRequirement.ts
var MEMO_REQUIRED_DATA_KEYS = [
  "config.memo_required",
  "config.requiring_memo"
];
var DEFAULT_HORIZON_URL = "https://horizon.stellar.org";
var DEFAULT_TIMEOUT_MS = 1e4;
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
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  AddressParseError,
  DEFAULT_HORIZON_URL,
  MEMO_HASH_BYTES,
  MEMO_HASH_HEX_LENGTH,
  MEMO_REQUIRED_DATA_KEYS,
  MEMO_TEXT_MAX_BYTES,
  MemoRequirementLookupError,
  decodeMuxed,
  detect,
  encodeMuxed,
  fetchMemoRequirement,
  isMemoRequiredFromAccountData,
  normalizeMemoTextId,
  parse,
  validate,
  validateMemo
});
