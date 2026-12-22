import { detect } from "../address/detect";
import { decodeMuxed } from "../muxed/decode";
import { normalizeMemoTextId } from "./memo";

export type RoutingSource = "muxed" | "memo" | "none";
export type WarningSeverity = "info" | "warn" | "error";
export type RoutingWarning = {
  code: string;
  severity: WarningSeverity;
  message: string;
  context?: Record<string, string>;
  normalization?: { original: string; normalized: string };
};

export interface RoutingInput {
  destination: string;
  memoType?: string;
  memoValue?: string;
  allowHashRouting?: boolean;
  minSeverityLevel?: WarningSeverity;
}

export interface RoutingResult {
  destinationBaseAccount: string | null;
  routingId: string | null;
  routingSource: RoutingSource;
  warnings: RoutingWarning[];
  destinationError?: RoutingWarning;
}

const hiddenChars = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f-\u1160\u17b4-\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufe00-\ufe0f\ufff0-\ufff8]/g;
const uint64Max = "18446744073709551615";

function add(warnings: RoutingWarning[], warning: RoutingWarning): void {
  warnings.push(warning);
}
function filterWarnings(warnings: RoutingWarning[], level: WarningSeverity): RoutingWarning[] {
  const rank = { info: 0, warn: 1, error: 2 };
  return warnings.filter((w) => rank[w.severity] >= rank[level]);
}

/** Extract canonical deposit-routing data. This function never throws for caller input. */
export function extractRouting(input: RoutingInput): RoutingResult {
  const warnings: RoutingWarning[] = [];
  const original = typeof input?.destination === "string" ? input.destination : "";
  const cleaned = original.replace(hiddenChars, "").trim();
  if (cleaned !== original) add(warnings, {
    code: "SANITIZED_HIDDEN_CHARS", severity: "info",
    message: "Destination was sanitized by removing hidden characters and surrounding whitespace."
  });
  const canonical = cleaned.toUpperCase();
  if (canonical !== cleaned) add(warnings, {
    code: "NON_CANONICAL_ADDRESS", severity: "warn",
    message: "Address normalized to uppercase",
    normalization: { original: cleaned, normalized: canonical }
  });

  const kind = detect(canonical);
  let base: string | null = null;
  let id: string | null = null;
  let source: RoutingSource = "none";
  let destinationError: RoutingWarning | undefined;

  if (kind === "C") {
    destinationError = { code: "INVALID_DESTINATION", severity: "error",
      message: "C address is not a valid destination", context: { destinationKind: "C" } };
    add(warnings, destinationError);
  } else if (kind === "G") {
    base = canonical;
  } else if (kind === "M") {
    try {
      const decoded = decodeMuxed(canonical);
      base = decoded.baseG;
      id = decoded.id.toString();
      source = "muxed";
      if (input.memoType && input.memoType !== "none") add(warnings, {
        code: "MEMO_IGNORED_FOR_MUXED", severity: "info",
        message: "Memo was ignored because the M-address already contains a routing ID."
      });
    } catch {
      destinationError = { code: "INVALID_STRKEY", severity: "error", message: "Destination is not a valid Stellar address." };
    add(warnings, destinationError);
    }
  } else {
    add(warnings, { code: "INVALID_STRKEY", severity: "error", message: "Destination is not a valid Stellar address." });
  }

  if (base !== null && source !== "muxed") {
    const memoType = input.memoType ?? "none";
    const memoValue = input.memoValue ?? "";
    if (memoType === "id" || memoType === "text") {
      const normalized = normalizeMemoTextId(memoValue).normalized;
      if (normalized !== null) {
        id = normalized;
        source = "memo";
        if (normalized !== memoValue) add(warnings, {
          code: "NON_CANONICAL_ROUTING_ID", severity: "warn",
          message: "Memo routing ID had leading zeros. Normalized to canonical decimal.",
          normalization: { original: memoValue, normalized }
        });
      } else if (memoType === "id") {
        add(warnings, { code: "MEMO_ID_INVALID_FORMAT", severity: "warn",
          message: "MEMO_ID must be an unsigned 64-bit integer." });
      } else if (memoValue !== "") {
        add(warnings, { code: "MEMO_TEXT_UNROUTABLE", severity: "info",
          message: "MEMO_TEXT is not a numeric routing ID and was not used for routing." });
      }
    } else if (memoType === "hash" || memoType === "return") {
      if (input.allowHashRouting) {
        if (/^[0-9a-fA-F]{64}$/.test(memoValue)) {
          id = memoValue.toLowerCase();
          source = "memo";
        } else {
          add(warnings, { code: "MEMO_TEXT_UNROUTABLE", severity: "warn",
            message: `Memo type ${memoType} must be a 32-byte hexadecimal value.` });
        }
      } else {
        add(warnings, { code: "UNSUPPORTED_MEMO_TYPE", severity: "warn",
          message: `Memo type ${memoType} is not supported for routing.`, context: { memoType } });
      }
    } else if (memoType !== "none") {
      add(warnings, { code: "UNSUPPORTED_MEMO_TYPE", severity: "warn",
        message: `Unrecognized memo type: ${memoType}`, context: { memoType: "unknown" } });
    }
  }

  // Keep the uint64 invariant explicit; the decimal string is never coerced to Number.
  if (id !== null && source !== "memo" && id.length > uint64Max.length) {
    id = null;
    source = "none";
  }
  return {
    destinationBaseAccount: base,
    routingId: id,
    routingSource: source,
    warnings: filterWarnings(warnings, input.minSeverityLevel ?? "info"),
    ...(destinationError ? { destinationError } : {})
  };
}
