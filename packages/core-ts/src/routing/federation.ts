export type FederationMemoType = "id" | "text" | "hash";

export interface RoutingInput {
  accountId: string;
  memoType?: FederationMemoType;
  memo?: string;
}

export interface ParsedFederationAddress {
  name: string;
  domain: string;
  address: string;
}

export type FederationErrorCode =
  | "INVALID_FEDERATION_ADDRESS"
  | "INVALID_FEDERATION_DOMAIN"
  | "FEDERATION_TOML_FETCH_FAILED"
  | "FEDERATION_SERVER_NOT_FOUND"
  | "FEDERATION_LOOKUP_FAILED"
  | "FEDERATION_LOOKUP_TIMEOUT"
  | "INVALID_FEDERATION_RESPONSE"
  | "FEDERATION_ACCOUNT_NOT_FOUND";

export class FederationError extends Error {
  readonly code: FederationErrorCode;
  readonly causeValue?: unknown;

  constructor(code: FederationErrorCode, message: string, causeValue?: unknown) {
    super(message);
    this.name = "FederationError";
    this.code = code;
    this.causeValue = causeValue;
    Object.setPrototypeOf(this, FederationError.prototype);
  }
}

export type FetchLike = (
  url: string,
  init?: { signal?: AbortSignal; headers?: Record<string, string> }
) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
}>;

export interface ResolveFederationAddressOptions {
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  signal?: AbortSignal;
  /**
   * Maximum size (characters/bytes approximation) accepted for stellar.toml and
   * federation JSON payloads. Defaults to 256 KiB.
   */
  maxResponseBytes?: number;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_RESPONSE_BYTES = 256 * 1024;
const MAX_ADDRESS_LENGTH = 256;
const MAX_NAME_LENGTH = 64;
const MAX_DOMAIN_LENGTH = 253;
const MAX_LABEL_LENGTH = 63;

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function isValidDomainLabel(label: string): boolean {
  if (label.length === 0 || label.length > MAX_LABEL_LENGTH) return false;
  if (!/^[A-Za-z0-9-]+$/.test(label)) return false;
  if (label.startsWith("-") || label.endsWith("-")) return false;
  return true;
}

function isIpLiteral(hostname: string): boolean {
  // IPv4
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) return true;
  // IPv6 literal in URL hostname form (e.g. [::1]) or plain.
  if (hostname.startsWith("[") && hostname.endsWith("]")) return true;
  if (hostname.includes(":")) return true;
  return false;
}

export function normalizeFederationDomain(domain: string): string {
  const trimmed = domain.trim().toLowerCase().replace(/\.+$/, "");
  if (trimmed.length === 0 || trimmed.length > MAX_DOMAIN_LENGTH) {
    throw new FederationError("INVALID_FEDERATION_DOMAIN", "Federation domain is missing or too long.");
  }
  if (hasControlChars(trimmed) || /\s/.test(trimmed) || trimmed.includes("/") || trimmed.includes("\\") || trimmed.includes("@")) {
    throw new FederationError("INVALID_FEDERATION_DOMAIN", "Federation domain contains invalid characters.");
  }
  if (isIpLiteral(trimmed)) {
    throw new FederationError("INVALID_FEDERATION_DOMAIN", "IP literals are not allowed as federation domains.");
  }

  const labels = trimmed.split(".");
  if (labels.length < 2 || !labels.every(isValidDomainLabel)) {
    throw new FederationError("INVALID_FEDERATION_DOMAIN", "Federation domain is not a valid hostname.");
  }

  const tld = labels[labels.length - 1];
  if (!/^[A-Za-z]{2,63}$/.test(tld)) {
    throw new FederationError("INVALID_FEDERATION_DOMAIN", "Federation domain must have a valid TLD.");
  }

  return trimmed;
}

export function parseFederationAddress(input: string): ParsedFederationAddress {
  if (typeof input !== "string") {
    throw new FederationError("INVALID_FEDERATION_ADDRESS", "Federation address must be a string.");
  }
  const trimmed = input.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_ADDRESS_LENGTH) {
    throw new FederationError("INVALID_FEDERATION_ADDRESS", "Federation address is empty or too long.");
  }
  if (hasControlChars(trimmed) || /\s/.test(trimmed)) {
    throw new FederationError("INVALID_FEDERATION_ADDRESS", "Federation address contains invalid characters.");
  }

  const firstStar = trimmed.indexOf("*");
  const lastStar = trimmed.lastIndexOf("*");
  if (firstStar <= 0 || firstStar !== lastStar || firstStar === trimmed.length - 1) {
    throw new FederationError(
      "INVALID_FEDERATION_ADDRESS",
      "Federation address must be in the form name*domain.tld."
    );
  }

  const name = trimmed.slice(0, firstStar);
  const domainRaw = trimmed.slice(firstStar + 1);
  if (name.length === 0 || name.length > MAX_NAME_LENGTH) {
    throw new FederationError("INVALID_FEDERATION_ADDRESS", "Federation address name is missing or too long.");
  }
  // Conservative name validation: SEP-0002 names are user-part strings; reject control/URL-reserved separators.
  if (!/^[A-Za-z0-9._+-]+$/.test(name)) {
    throw new FederationError("INVALID_FEDERATION_ADDRESS", "Federation address name contains unsupported characters.");
  }

  const domain = normalizeFederationDomain(domainRaw);
  const normalized = `${name.toLowerCase()}*${domain}`;
  return { name: name.toLowerCase(), domain, address: normalized };
}

function getFetchImpl(options: ResolveFederationAddressOptions): FetchLike {
  const impl = options.fetchImpl ?? (globalThis.fetch as unknown as FetchLike | undefined);
  if (!impl) {
    throw new FederationError(
      "FEDERATION_LOOKUP_FAILED",
      "No fetch implementation available; provide options.fetchImpl."
    );
  }
  return impl;
}

async function withTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  externalSignal?: AbortSignal,
  timeoutCode: FederationErrorCode = "FEDERATION_LOOKUP_TIMEOUT"
): Promise<T> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", onAbort, { once: true });
  }
  const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : undefined;
  try {
    return await fn(controller.signal);
  } catch (error) {
    if ((error as Error)?.name === "AbortError") {
      throw new FederationError(timeoutCode, "Federation request timed out.");
    }
    throw error;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onAbort);
  }
}

async function readTextBounded(response: { text(): Promise<string> }, maxBytes: number, code: FederationErrorCode): Promise<string> {
  const text = await response.text();
  if (text.length > maxBytes) {
    throw new FederationError(code, "Federation response exceeded maximum allowed size.");
  }
  return text;
}

async function readJsonBounded(response: { text(): Promise<string> }, maxBytes: number, code: FederationErrorCode): Promise<unknown> {
  const text = await readTextBounded(response, maxBytes, code);
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new FederationError(code, "Federation response was not valid JSON.", error);
  }
}

export function extractFederationServer(tomlText: string): string | null {
  if (typeof tomlText !== "string" || tomlText.length === 0) return null;
  // Minimal TOML parse: find FEDERATION_SERVER = "https://..." (or single-quoted).
  // Ignore comments and non-matching lines.
  const lines = tomlText.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.match(/^FEDERATION_SERVER\s*=\s*(?:"([^"]*)"|'([^']*)')\s*(?:#.*)?$/);
    if (m) {
      const value = (m[1] ?? m[2] ?? "").trim();
      return value || null;
    }
  }
  return null;
}

function validateFederationServerUrl(urlText: string, domain: string): URL {
  let url: URL;
  try {
    url = new URL(urlText);
  } catch (error) {
    throw new FederationError("FEDERATION_SERVER_NOT_FOUND", "FEDERATION_SERVER is not a valid URL.", error);
  }
  if (url.protocol !== "https:") {
    throw new FederationError("FEDERATION_SERVER_NOT_FOUND", "FEDERATION_SERVER must use https.");
  }
  if (url.username || url.password) {
    throw new FederationError("FEDERATION_SERVER_NOT_FOUND", "FEDERATION_SERVER must not include credentials.");
  }
  try {
    normalizeFederationDomain(url.hostname);
  } catch (error) {
    throw new FederationError(
      "FEDERATION_SERVER_NOT_FOUND",
      "FEDERATION_SERVER hostname must be a valid domain.",
      error
    );
  }
  void domain;
  return url;
}

function isStellarAccountId(value: string): boolean {
  return /^G[A-Z2-7]{55}$/.test(value);
}

function isMuxedAccountId(value: string): boolean {
  return /^M[A-Z2-7]{68}$/.test(value);
}

function normalizeMemoType(value: unknown): FederationMemoType | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") {
    throw new FederationError("INVALID_FEDERATION_RESPONSE", "Federation response memo_type must be a string.");
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === "id" || normalized === "text" || normalized === "hash") return normalized;
  throw new FederationError("INVALID_FEDERATION_RESPONSE", "Federation response memo_type is unsupported.");
}

function normalizeMemo(memoType: FederationMemoType | undefined, value: unknown): string | undefined {
  if (memoType === undefined) {
    if (value === undefined || value === null || value === "") return undefined;
    // Some servers return memo without memo_type; reject as ambiguous.
    throw new FederationError("INVALID_FEDERATION_RESPONSE", "Federation response memo requires memo_type.");
  }
  if (value === undefined || value === null || value === "") {
    throw new FederationError("INVALID_FEDERATION_RESPONSE", "Federation response memo is missing for memo_type.");
  }
  if (typeof value !== "string" && typeof value !== "number") {
    throw new FederationError("INVALID_FEDERATION_RESPONSE", "Federation response memo must be a string or number.");
  }
  const memo = String(value);
  if (memo.length > 128 || hasControlChars(memo)) {
    throw new FederationError("INVALID_FEDERATION_RESPONSE", "Federation response memo is invalid.");
  }
  if (memoType === "id") {
    if (!/^\d+$/.test(memo)) {
      throw new FederationError("INVALID_FEDERATION_RESPONSE", "Federation response memo_id is invalid.");
    }
  }
  if (memoType === "hash") {
    if (!/^[A-Fa-f0-9]{64}$/.test(memo)) {
      throw new FederationError("INVALID_FEDERATION_RESPONSE", "Federation response memo hash is invalid.");
    }
  }
  return memo;
}

export async function resolveFederationAddress(
  input: string,
  options: ResolveFederationAddressOptions = {}
): Promise<RoutingInput> {
  const parsed = parseFederationAddress(input);
  const fetchImpl = getFetchImpl(options);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;

  const tomlUrl = `https://${parsed.domain}/.well-known/stellar.toml`;
  const tomlResponse = await withTimeout(async (signal) => {
    try {
      return await fetchImpl(tomlUrl, { signal, headers: { Accept: "text/plain, application/toml, */*" } });
    } catch (error) {
      throw new FederationError("FEDERATION_TOML_FETCH_FAILED", `Failed to fetch stellar.toml: ${(error as Error)?.message ?? String(error)}`, error);
    }
  }, timeoutMs, options.signal, "FEDERATION_LOOKUP_TIMEOUT").catch((error) => {
    if (error instanceof FederationError) throw error;
    throw new FederationError("FEDERATION_TOML_FETCH_FAILED", "Failed to fetch stellar.toml.", error);
  });

  if (!tomlResponse.ok) {
    throw new FederationError("FEDERATION_TOML_FETCH_FAILED", `stellar.toml request failed with HTTP ${tomlResponse.status}.`);
  }
  const tomlText = await readTextBounded(tomlResponse, maxBytes, "FEDERATION_TOML_FETCH_FAILED");
  const federationServerRaw = extractFederationServer(tomlText);
  if (!federationServerRaw) {
    throw new FederationError("FEDERATION_SERVER_NOT_FOUND", "stellar.toml does not define FEDERATION_SERVER.");
  }
  const federationServer = validateFederationServerUrl(federationServerRaw, parsed.domain);

  const lookupUrl = new URL(federationServer.toString());
  lookupUrl.searchParams.set("q", parsed.address);
  lookupUrl.searchParams.set("type", "name");

  const lookupResponse = await withTimeout(async (signal) => {
    try {
      return await fetchImpl(lookupUrl.toString(), { signal, headers: { Accept: "application/json" } });
    } catch (error) {
      throw new FederationError("FEDERATION_LOOKUP_FAILED", `Federation lookup failed: ${(error as Error)?.message ?? String(error)}`, error);
    }
  }, timeoutMs, options.signal, "FEDERATION_LOOKUP_TIMEOUT").catch((error) => {
    if (error instanceof FederationError) throw error;
    throw new FederationError("FEDERATION_LOOKUP_FAILED", "Federation lookup failed.", error);
  });

  if (lookupResponse.status === 404) {
    throw new FederationError("FEDERATION_ACCOUNT_NOT_FOUND", "Federation address was not found.");
  }
  if (!lookupResponse.ok) {
    throw new FederationError("FEDERATION_LOOKUP_FAILED", `Federation lookup failed with HTTP ${lookupResponse.status}.`);
  }

  const payload = await readJsonBounded(lookupResponse, maxBytes, "INVALID_FEDERATION_RESPONSE");
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new FederationError("INVALID_FEDERATION_RESPONSE", "Federation response must be a JSON object.");
  }
  const record = payload as Record<string, unknown>;

  const accountIdRaw = record.account_id;
  if (typeof accountIdRaw !== "string" || (!isStellarAccountId(accountIdRaw) && !isMuxedAccountId(accountIdRaw))) {
    throw new FederationError("INVALID_FEDERATION_RESPONSE", "Federation response account_id is missing or invalid.");
  }

  const memoType = normalizeMemoType(record.memo_type);
  const memo = normalizeMemo(memoType, record.memo);

  return {
    accountId: accountIdRaw,
    ...(memoType ? { memoType } : {}),
    ...(memo ? { memo } : {}),
  };
}
