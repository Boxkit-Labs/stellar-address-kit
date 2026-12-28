import { A as AddressKind, P as ParseResult, a as RoutingInput, R as RoutingResult, W as Warning, K as KnownMemoType, b as WarningCode, c as WarningSeverity } from './types-GKrOvKZ4.mjs';
export { d as Address, e as AddressParseError, E as ErrorCode, f as RoutingSource, g as WARNING_SEVERITIES, r as routingIdAsBigInt } from './types-GKrOvKZ4.mjs';
import { Transaction, FeeBumpTransaction } from '@stellar/stellar-sdk';

/**
 * Identifies the Stellar address kind from a string input.
 * Supports G (Ed25519), M (Muxed/SEP-23), and C (Contract) addresses.
 * Returns "invalid" if the input does not match a supported format.
 */
declare function detect(address: string): "G" | "M" | "C" | "invalid";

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
 * This function never throws. Any invalid input is returned as the
 * `{ kind: "invalid", error }` variant of {@link ParseResult}.
 *
 * @param address - The Stellar address string to parse.
 * @returns A {@link ParseResult} containing the parsed address components or
 * a structured error.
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

declare class ExtractRoutingError extends Error {
    constructor(message: string);
}
/**
 * Extracts deposit routing information from a Stellar address and memo.
 *
 * This function never throws for arbitrary string input. Invalid
 * destinations are reported through `destinationError` on the result.
 *
 * Routing Policy:
 * 1. M-addresses: Routing ID is extracted from the address; any memo is ignored for routing.
 * 2. G-addresses: Routing ID is extracted from MEMO_ID or numeric MEMO_TEXT if valid.
 * 3. When allowHashRouting is enabled, a 32-byte hex MEMO_HASH or MEMO_RETURN
 *    is used as the routing ID (normalized to lowercase).
 *
 * @param input - The destination address and optional memo components.
 * @param config - Optional configuration for routing extraction.
 * @returns A result containing the base account, routing ID, source, and any warnings.
 */
declare function extractRouting(input: RoutingInput, config?: {
    allowHashRouting?: boolean;
}): RoutingResult;

type NormalizeResult = {
    normalized: string | null;
    warnings: Warning[];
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
 * Canonical severity for every warning code. Identical tables live in
 * core-go (`address.DefaultSeverity`) and core-dart (`WarningSeverity.forCode`).
 */
declare const WARNING_SEVERITY: Readonly<Record<WarningCode, WarningSeverity>>;
/**
 * Ranks a severity: info (0) < warn (1) < error (2). Unrecognised values rank
 * as info so a filter never silently drops them.
 */
declare function severityRank(severity: string | undefined | null): number;
/**
 * Returns the warnings whose severity is at least `minSeverityLevel`, in their
 * original order. An omitted or unrecognised threshold keeps every warning, so
 * a typo in a strict configuration never hides a warning.
 */
declare function filterWarningsBySeverity<W extends Pick<Warning, "severity">>(warnings: readonly W[], minSeverityLevel?: WarningSeverity | string | null): W[];

/**
 * SEP-0029 account data keys that flag a destination as requiring a memo.
 *
 * `config.memo_required` is the key defined by SEP-0029. `config.requiring_memo`
 * is a variant seen on some custodial accounts and is honoured as well.
 */
declare const MEMO_REQUIRED_DATA_KEYS: readonly ["config.memo_required", "config.requiring_memo"];
declare const MISSING_REQUIRED_MEMO_MESSAGE = "Destination account requires a memo (SEP-0029), but no routing ID was provided.";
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
type ExtractRoutingAsyncOptions = MemoRequirementOptions & {
    /** Forwarded to {@link extractRouting}. */
    allowHashRouting?: boolean;
    /**
     * Custom requirement lookup. When provided, Horizon options are ignored and
     * this function is called with the destination base account instead.
     */
    fetchMemoRequirement?: MemoRequirementFetcher;
};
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
/**
 * Runs {@link extractRouting} and then checks the destination's SEP-0029 memo
 * requirement. When the account requires a memo but no routing ID was
 * extracted, a `MISSING_REQUIRED_MEMO` warning with severity `error` is
 * appended.
 *
 * The lookup is skipped when the synchronous result has no base account,
 * already carries a routing ID (including every M-address), or reports a
 * destination error. Lookup failures fail open: the synchronous result is
 * returned unchanged, so a Horizon outage never breaks parsing.
 *
 * Invalid destinations are returned as structured `destinationError` results
 * by {@link extractRouting}; they propagate unchanged through this async API.
 */
declare function extractRoutingAsync(input: RoutingInput, options?: ExtractRoutingAsyncOptions): Promise<RoutingResult>;

/**
 * SEP-0002 federation address resolution.
 *
 * Resolves a human-readable `name*domain.tld` address into a normalized
 * {@link RoutingInput} by:
 *   1. fetching `https://<domain>/.well-known/stellar.toml` (SEP-0001) and
 *      reading its `FEDERATION_SERVER`,
 *   2. querying `<FEDERATION_SERVER>?q=<address>&type=name`,
 *   3. validating the returned `account_id` / `memo_type` / `memo`.
 */
type FederationErrorCode = "INVALID_FEDERATION_ADDRESS" | "STELLAR_TOML_FETCH_FAILED" | "FEDERATION_SERVER_NOT_FOUND" | "FEDERATION_LOOKUP_FAILED" | "INVALID_FEDERATION_RESPONSE";
/**
 * Error thrown by {@link resolveFederationAddress}. `code` is machine-readable.
 */
declare class FederationError extends Error {
    code: FederationErrorCode;
    readonly input: string;
    constructor(code: FederationErrorCode, input: string, message: string);
}
/** The subset of the WHATWG `Response` used by the resolver. */
type FederationFetchResponse = {
    ok: boolean;
    status: number;
    headers?: {
        get(name: string): string | null;
    };
    text(): Promise<string>;
};
/** The subset of the WHATWG `RequestInit` used by the resolver. */
type FederationFetchInit = {
    signal?: AbortSignal;
    headers?: Record<string, string>;
    redirect?: "error" | "follow" | "manual";
};
/** A `fetch`-compatible function. Inject one to mock or customize HTTP. */
type FederationFetch = (url: string, init?: FederationFetchInit) => Promise<FederationFetchResponse>;
type ResolveFederationOptions = {
    /** Custom fetch implementation. Defaults to `globalThis.fetch`. */
    fetchImpl?: FederationFetch;
    /** Per-request timeout in milliseconds. Defaults to 10000. */
    timeoutMs?: number;
};
type ParsedFederationAddress = {
    name: string;
    domain: string;
};
/**
 * Parses and validates the syntax of a federation address (`name*domain.tld`).
 *
 * The name may not contain `*`, `>`, whitespace or control characters. The
 * domain must be a plain DNS hostname (no scheme, port, path, userinfo or IP
 * literal). The domain is lowercased; internationalized domains are converted
 * to punycode.
 *
 * @throws {FederationError} `INVALID_FEDERATION_ADDRESS`
 */
declare function parseFederationAddress(address: string): ParsedFederationAddress;
/**
 * Resolves a SEP-0002 federation address (`user*domain.com`) into a
 * {@link RoutingInput} ready to pass to `extractRouting`.
 *
 * @param address - The federation address to resolve.
 * @param options - Optional `fetchImpl` and `timeoutMs`.
 * @returns A `RoutingInput` with the resolved `destination`, the memo type
 * (`"none"` when the server returns none) and memo value. `MEMO_HASH` values,
 * which SEP-0002 transmits as base64, are returned as 64 hex characters.
 * @throws {FederationError} with one of `INVALID_FEDERATION_ADDRESS`,
 * `STELLAR_TOML_FETCH_FAILED`, `FEDERATION_SERVER_NOT_FOUND`,
 * `FEDERATION_LOOKUP_FAILED` or `INVALID_FEDERATION_RESPONSE`.
 */
declare function resolveFederationAddress(address: string, options?: ResolveFederationOptions): Promise<RoutingInput>;

/** Operation types that carry a payment destination. */
type PaymentOperationType = "payment" | "pathPaymentStrictReceive" | "pathPaymentStrictSend";
/** A Horizon transaction record (only the envelope is required). */
type HorizonTransactionLike = {
    envelope_xdr: string;
};
/**
 * Any transaction shape accepted by {@link extractAllRoutingFromTx}:
 * a decoded `Transaction` / `FeeBumpTransaction` from `@stellar/stellar-sdk`,
 * a base64 TransactionEnvelope XDR string, or a Horizon transaction record.
 */
type TransactionInput = Transaction | FeeBumpTransaction | string | HorizonTransactionLike;
type ExtractFromTxOptions = {
    /** Network passphrase used to decode XDR input. Defaults to the public network. */
    networkPassphrase?: string;
    /** Forwarded to `extractRouting`. */
    allowHashRouting?: boolean;
    /** Forwarded to `extractRouting`. */
    minSeverityLevel?: WarningSeverity;
};
type TxRoutingResult = {
    /** Zero-based index of the operation in the transaction. */
    operationIndex: number;
    operationType: PaymentOperationType;
    /** Canonical routing result for the operation destination and tx memo. */
    routing: RoutingResult;
};
declare class ExtractFromTxError extends Error {
    constructor(message: string);
}
/**
 * Extracts routing results for every payment-like operation
 * (`payment`, `pathPaymentStrictReceive`, `pathPaymentStrictSend`) in a
 * transaction, in operation order. Non-payment operations are ignored.
 * Fee-bump transactions are unwrapped to their inner transaction. The
 * transaction memo applies to every operation, and an operation-level source
 * account overrides the transaction source.
 */
declare function extractAllRoutingFromTx(tx: TransactionInput, options?: ExtractFromTxOptions): TxRoutingResult[];
/**
 * Extracts the routing result for the first payment-like operation in a
 * transaction. Returns `null` when the transaction has no payment operation.
 */
declare function extractRoutingFromTx(tx: TransactionInput, options?: ExtractFromTxOptions): TxRoutingResult | null;

export { AddressKind, DEFAULT_HORIZON_URL, ExtractFromTxError, type ExtractFromTxOptions, type ExtractRoutingAsyncOptions, ExtractRoutingError, FederationError, type FederationErrorCode, type FederationFetch, type FederationFetchInit, type FederationFetchResponse, type FetchLike, type HorizonTransactionLike, KnownMemoType, MEMO_HASH_BYTES, MEMO_HASH_HEX_LENGTH, MEMO_REQUIRED_DATA_KEYS, MEMO_TEXT_MAX_BYTES, MISSING_REQUIRED_MEMO_MESSAGE, type MemoRequirementFetcher, MemoRequirementLookupError, type MemoRequirementOptions, type MemoValidationError, type MemoValidationErrorCode, type MemoValidationResult, type NormalizeResult, ParseResult, type ParsedFederationAddress, type PaymentOperationType, type ResolveFederationOptions, RoutingInput, RoutingResult, type TransactionInput, type TxRoutingResult, WARNING_SEVERITY, Warning, WarningCode, WarningSeverity, decodeMuxed, detect, encodeMuxed, extractAllRoutingFromTx, extractRouting, extractRoutingAsync, extractRoutingFromTx, fetchMemoRequirement, filterWarningsBySeverity, isMemoRequiredFromAccountData, normalizeMemoTextId, parse, parseFederationAddress, resolveFederationAddress, severityRank, validate, validateMemo };
