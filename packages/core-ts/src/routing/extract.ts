import { decodeMuxedAccount } from "../muxed/decode";
import { isMuxedAddress, validate } from "../address/validate";
import type { MemoType } from "./memo";

export type RoutingSource = "muxed" | "memo" | "none";
export type SeverityLevel = "info" | "warn" | "error";

export interface RoutingWarning {
  code: string;
  severity: SeverityLevel;
  message: string;
  context?: Record<string, string>;
  normalization?: {
    original: string;
    normalized: string;
  };
}

export interface RoutingInput {
  destination?: string | null;
  address?: string | null;
  memoType?: MemoType | string | null;
  memoValue?: string | number | bigint | null;
  allowHashRouting?: boolean;
  minSeverityLevel?: SeverityLevel;
}

export interface RoutingResult {
  destinationBaseAccount: string | null;
  routingId: string | null;
  routingSource: RoutingSource;
  warnings: RoutingWarning[];
}

const SEVERITY_RANK: Record<SeverityLevel, number> = {
  info: 0,
  warn: 1,
  error: 2,
};

const HIDDEN_CHAR_RE =
  /[\s\u0000-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF0-\uFFF8]|\u2066|\u2067|\u2068|\u2069/g;

function sanitizeDestination(value: string): { value: string; changed: boolean } {
  const sanitized = value.replace(HIDDEN_CHAR_RE, "").trim();
  return { value: sanitized, changed: sanitized !== value };
}

function filterWarnings(
  warnings: RoutingWarning[],
  minSeverityLevel: SeverityLevel | undefined,
): RoutingWarning[] {
  const min = minSeverityLevel ?? "info";
  const rank = SEVERITY_RANK[min] ?? 0;
  return warnings.filter((warning) => (SEVERITY_RANK[warning.severity] ?? 0) >= rank);
}

function canonicalizeNumericId(
  raw: string,
  warnings: RoutingWarning[],
): string | null {
  const trimmed = raw.trim();
  if (!/^[0-9]+$/.test(trimmed)) return null;
  const normalized = trimmed.replace(/^0+(?=\d)/, "");
  if (normalized !== trimmed) {
    warnings.push({
      code: "NON_CANONICAL_ROUTING_ID",
      severity: "warn",
      message: "Memo routing ID had leading zeros. Normalized to canonical decimal.",
      normalization: { original: trimmed, normalized },
    });
  }
  return normalized;
}

function isHex32(value: string): boolean {
  return /^[0-9a-fA-F]{64}$/.test(value);
}

function memoTypeName(value: string | null | undefined): string {
  if (value == null) return "none";
  return String(value).toLowerCase();
}

export function extractRouting(input: RoutingInput): RoutingResult {
  const warnings: RoutingWarning[] = [];
  const rawDestination = String(input.destination ?? input.address ?? "");
  const { value: destination, changed } = sanitizeDestination(rawDestination);
  if (changed) {
    warnings.push({
      code: "SANITIZED_HIDDEN_CHARS",
      severity: "info",
      message:
        "Destination was sanitized by removing hidden characters and surrounding whitespace.",
    });
  }

  const normalizedDestination = destination.toUpperCase();
  const minSeverityLevel = input.minSeverityLevel;
  const result = (
    destinationBaseAccount: string | null,
    routingId: string | null,
    routingSource: RoutingSource,
    extraWarnings: RoutingWarning[] = [],
  ): RoutingResult => ({
    destinationBaseAccount,
    routingId,
    routingSource,
    warnings: filterWarnings([...warnings, ...extraWarnings], minSeverityLevel),
  });

  if (!normalizedDestination) {
    return result(null, null, "none", [
      {
        code: "INVALID_DESTINATION",
        severity: "error",
        message: "Destination is required",
      },
    ]);
  }

  if (normalizedDestination.startsWith("C")) {
    return result(null, null, "none", [
      {
        code: "INVALID_DESTINATION",
        severity: "error",
        message: "C address is not a valid destination",
        context: { destinationKind: "C" },
      },
    ]);
  }

  if (normalizedDestination !== destination) {
    warnings.push({
      code: "NON_CANONICAL_ADDRESS",
      severity: "warn",
      message: "Address normalized to uppercase",
      normalization: { original: destination, normalized: normalizedDestination },
    });
  }

  let destinationBaseAccount: string | null = null;
  let routingId: string | null = null;
  let routingSource: RoutingSource = "none";

  if (normalizedDestination.startsWith("M")) {
    if (!isMuxedAddress(normalizedDestination)) {
      return result(null, null, "none", [
        {
          code: "INVALID_DESTINATION",
          severity: "error",
          message: "Invalid M address",
        },
      ]);
    }
    try {
      const decoded = decodeMuxedAccount(normalizedDestination);
      destinationBaseAccount = decoded.baseAccount;
      routingId = decoded.id;
      routingSource = "muxed";
    } catch {
      return result(null, null, "none", [
        {
          code: "INVALID_DESTINATION",
          severity: "error",
          message: "Invalid M address",
        },
      ]);
    }
  } else if (normalizedDestination.startsWith("G")) {
    if (!validate(normalizedDestination, "G")) {
      return result(null, null, "none", [
        {
          code: "INVALID_DESTINATION",
          severity: "error",
          message: "Invalid G address",
        },
      ]);
    }
    destinationBaseAccount = normalizedDestination;
  } else {
    return result(null, null, "none", [
      {
        code: "INVALID_DESTINATION",
        severity: "error",
        message: "Invalid destination address",
      },
    ]);
  }

  // M-address IDs take priority over memos.
  if (routingSource === "muxed") {
    return result(destinationBaseAccount, routingId, routingSource);
  }

  const memoType = memoTypeName(input.memoType);
  const memoValue = input.memoValue == null ? "" : String(input.memoValue);

  if (memoType === "none" || memoType === "memo_none" || memoValue === "") {
    return result(destinationBaseAccount, null, "none");
  }

  if (memoType === "id" || memoType === "memo_id") {
    const normalized = canonicalizeNumericId(memoValue, warnings);
    if (normalized == null) {
      return result(destinationBaseAccount, null, "none", [
        {
          code: "INVALID_MEMO",
          severity: "error",
          message: "MEMO_ID must be a canonical uint64 decimal string",
        },
      ]);
    }
    return result(destinationBaseAccount, normalized, "memo");
  }

  if (memoType === "text" || memoType === "memo_text") {
    const normalized = canonicalizeNumericId(memoValue, warnings);
    if (normalized == null) {
      return result(destinationBaseAccount, null, "none", [
        {
          code: "MEMO_TEXT_UNROUTABLE",
          severity: "warn",
          message: "MEMO_TEXT is not a numeric routing ID",
        },
      ]);
    }
    return result(destinationBaseAccount, normalized, "memo");
  }

  if (memoType === "hash" || memoType === "memo_hash" || memoType === "return" || memoType === "memo_return") {
    const shortType = memoType.replace("memo_", "");
    if (!input.allowHashRouting) {
      return result(destinationBaseAccount, null, "none", [
        {
          code: "UNSUPPORTED_MEMO_TYPE",
          severity: "warn",
          message: `Memo type ${shortType} is not supported for routing.`,
          context: { memoType: shortType },
        },
      ]);
    }
    const trimmed = memoValue.trim();
    if (!isHex32(trimmed)) {
      return result(destinationBaseAccount, null, "none", [
        {
          code: "MEMO_TEXT_UNROUTABLE",
          severity: "warn",
          message: `MEMO_${shortType.toUpperCase()} must be a 32-byte hex string when hash routing is enabled`,
        },
      ]);
    }
    return result(destinationBaseAccount, trimmed.toLowerCase(), "memo");
  }

  return result(destinationBaseAccount, null, "none", [
    {
      code: "UNSUPPORTED_MEMO_TYPE",
      severity: "warn",
      message: `Unrecognized memo type: ${memoType}`,
      context: { memoType: "unknown" },
    },
  ]);
}
