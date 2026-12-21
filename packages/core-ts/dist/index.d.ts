type ErrorCode = "INVALID_CHECKSUM" | "INVALID_LENGTH" | "INVALID_BASE32" | "REJECTED_SEED_KEY" | "REJECTED_PREAUTH" | "REJECTED_HASH_X" | "FEDERATION_ADDRESS_NOT_SUPPORTED" | "UNKNOWN_PREFIX";
/**
 * Represents an error encountered during the parsing of a Stellar address.
 * Includes a machine-readable ErrorCode and the original input string.
 */
declare class AddressParseError extends Error {
    code: ErrorCode;
    readonly input: string;
    constructor(code: ErrorCode, input: string, message: string);
}

/**
 * Identifies the Stellar address kind from a string input.
 * Supports G (Ed25519), M (Muxed/SEP-23), and C (Contract) addresses.
 * Returns "invalid" if the input does not match a supported format.
 */
declare function detect(address: string): "G" | "M" | "C" | "invalid";

type AddressKind = "G" | "M" | "C";
type Address = {
    kind: "G";
    address: string;
} | {
    kind: "M";
    address: string;
    baseG: string;
    muxedId: bigint;
} | {
    kind: "C";
    address: string;
};
type ParseResult = Address | {
    kind: "invalid";
    error: {
        code: ErrorCode;
        input: string;
        message: string;
    };
};

/**
  * This function first detects the address type using {@link detect}.
  * - If the address is invalid, it returns `false`.
  * - If no `kind` is provided, any valid address returns `true`.
  * - If `kind` is provided, the address must match that type.
  *
  * @param address - The address string to validate.
  * @param AddressKindind - Optional expected address type: `"G"`, `"M"`, or `"C"`.
  * @returns `true` if the address is valid (and matches `kind` if provided), otherwise `false`.
  *
  * @example
  * validate("GBRPYHIL2C...");        // true
  * validate("MA3D5F...", "M");       // true
  * validate("CA7Q...", "G");         // false
  * validate("invalid");              // false
 */
declare function validate(address: string, kind?: AddressKind): boolean;

/**
 * Parses a Stellar address string and returns a structured result.
 * Supports G (Public Key), C (Contract), and M (Muxed) addresses.
 *
 * Validation order: seed-key and federation rejection, then prefix, length
 * and Base32 structure, and finally the checksum. This ensures each failure
 * mode is reported with its specific error code instead of being
 * misclassified as a generic checksum failure.
 *
 * @param address - The Stellar address string to parse.
 * @returns A {@link ParseResult} containing the parsed address components.
 * @throws {AddressParseError} With a specific code describing why validation
 * failed: REJECTED_SEED_KEY, FEDERATION_ADDRESS_NOT_SUPPORTED, UNKNOWN_PREFIX,
 * INVALID_LENGTH, INVALID_BASE32, or INVALID_CHECKSUM.
 */
declare function parse(address: string): ParseResult;

/**
 * Encodes a base G address and numeric ID into a muxed Stellar address (SEP-23).
 * Uses BigInt for the ID to prevent precision loss and ensures the ID is within uint64 boundaries.
 *
 * @param baseG - Ed25519 public key string starting with 'G'.
 * @param id - The 64-bit routing ID as a BigInt.
 * @returns The encoded muxed address string starting with 'M'.
 * @throws {TypeError} If ID is not a BigInt.
 * @throws {RangeError} If ID is outside the uint64 range [0, 2^64-1].
 */
declare function encodeMuxed(baseG: string, id: bigint): string;

/**
 * Decodes a muxed Stellar address (SEP-23) into its base account and ID.
 * Uses the official Stellar SDK MuxedAccount parser to ensure specification compliance.
 *
 * @param mAddress - The muxed address string starting with 'M'.
 * @returns Metadata containing the base G address and the 64-bit BigInt ID.
 * @throws {Error} If the address is not a valid muxed address.
 */
declare function decodeMuxed(mAddress: string): {
    baseG: string;
    id: bigint;
};

type KnownMemoType = "none" | "id" | "text" | "hash" | "return";
type NormalizeResult = {
    normalized: string | null;
};
/**
 * Maximum UTF-8 byte length of a MEMO_TEXT value (Stellar protocol limit).
 */
declare const MEMO_TEXT_MAX_BYTES = 28;
/**
 * Byte length of a MEMO_HASH / MEMO_RETURN value.
 */
declare const MEMO_HASH_BYTES = 32;
/**
 * Number of hex characters encoding a MEMO_HASH / MEMO_RETURN value.
 */
declare const MEMO_HASH_HEX_LENGTH: number;
type MemoValidationErrorCode = "MEMO_TEXT_TOO_LONG" | "MEMO_ID_INVALID" | "MEMO_HASH_INVALID";
type MemoValidationError = {
    code: MemoValidationErrorCode;
    message: string;
};
type MemoValidationResult = {
    valid: boolean;
    /**
     * Length of the memo value in UTF-8 bytes (never UTF-16 code units, so
     * multi-byte characters are counted correctly).
     */
    byteLength: number;
    /**
     * Protocol limit for the memo type, expressed in `lengthUnit`, or null when
     * the memo type has no length limit (e.g. MEMO_ID).
     */
    maxLength: number | null;
    /**
     * Unit `maxLength` is expressed in: UTF-8 bytes for MEMO_TEXT, hex
     * characters for MEMO_HASH / MEMO_RETURN, null when unbounded.
     */
    lengthUnit: "bytes" | "characters" | null;
    error: MemoValidationError | null;
};
/**
 * Validates a memo value against the Stellar protocol limits for its type:
 * MEMO_TEXT must fit in 28 UTF-8 bytes, MEMO_ID must be an unsigned 64-bit
 * integer, and MEMO_HASH / MEMO_RETURN must be 32 bytes (64 hex characters).
 *
 * @param value - The raw memo value as entered by the user.
 * @param type - The memo type the value will be submitted as.
 * @returns The UTF-8 byte length, the applicable protocol limit, and the first
 * violation found (or null when the value is valid).
 */
declare function validateMemo(value: string, type: KnownMemoType): MemoValidationResult;
/**
 * Normalizes a numeric string into a canonical uint64 representation.
 * Strips leading zeros and validates that the value is within uint64 boundaries.
 *
 * @param s - The numeric string to normalize.
 * @returns Result containing the normalized string (or null if invalid) and any warnings.
 */
declare function normalizeMemoTextId(s: string): NormalizeResult;

/**
 * SEP-0029 account data keys that flag a destination as requiring a memo.
 *
 * `config.memo_required` is the key defined by SEP-0029. `config.requiring_memo`
 * is a variant seen on some custodial accounts and is honoured as well.
 */
declare const MEMO_REQUIRED_DATA_KEYS: readonly ["config.memo_required", "config.requiring_memo"];
declare const DEFAULT_HORIZON_URL = "https://horizon.stellar.org";
/** Minimal subset of the WHATWG `fetch` signature used for Horizon lookups. */
type FetchLike = (url: string, init?: {
    signal?: AbortSignal;
    headers?: Record<string, string>;
}) => Promise<{
    ok: boolean;
    status: number;
    json(): Promise<unknown>;
}>;
type MemoRequirementOptions = {
    /** Horizon base URL. Defaults to the public network, {@link DEFAULT_HORIZON_URL}. */
    horizonUrl?: string;
    /** `fetch` implementation. Defaults to `globalThis.fetch`. */
    fetch?: FetchLike;
    /** Request timeout in milliseconds. Defaults to 10 000. Use 0 to disable. */
    timeoutMs?: number;
    /** Optional caller-supplied abort signal. */
    signal?: AbortSignal;
};
/**
 * Resolves whether a base account requires a memo. Accepts any source
 * (Horizon, an indexer, a cache); {@link fetchMemoRequirement} is the default.
 */
type MemoRequirementFetcher = (accountId: string) => Promise<boolean>;
declare class MemoRequirementLookupError extends Error {
    readonly status?: number;
    constructor(message: string, status?: number);
}
/**
 * Inspects the `data` object of a Horizon account record (values are base64
 * encoded) and reports whether any SEP-0029 memo-required flag is set.
 */
declare function isMemoRequiredFromAccountData(data: unknown): boolean;
/**
 * Queries Horizon `GET /accounts/{accountId}` and reports whether the account
 * requires a memo per SEP-0029.
 *
 * - Resolves `false` when the account does not exist (HTTP 404): an
 *   unfunded account cannot carry SEP-0029 data entries.
 * - Rejects with {@link MemoRequirementLookupError} for any other non-2xx
 *   response, a network failure, a timeout, or an unreadable body.
 */
declare function fetchMemoRequirement(accountId: string, options?: MemoRequirementOptions): Promise<boolean>;

export { type Address, type AddressKind, AddressParseError, DEFAULT_HORIZON_URL, type ErrorCode, type FetchLike, type KnownMemoType, MEMO_HASH_BYTES, MEMO_HASH_HEX_LENGTH, MEMO_REQUIRED_DATA_KEYS, MEMO_TEXT_MAX_BYTES, type MemoRequirementFetcher, MemoRequirementLookupError, type MemoRequirementOptions, type MemoValidationError, type MemoValidationErrorCode, type MemoValidationResult, type NormalizeResult, type ParseResult, decodeMuxed, detect, encodeMuxed, fetchMemoRequirement, isMemoRequiredFromAccountData, normalizeMemoTextId, parse, validate, validateMemo };
