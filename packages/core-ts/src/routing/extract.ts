import { RoutingInput, RoutingResult } from "./types";
import { Warning, WarningSeverity } from "../address/types";
import { parse } from "../address/parse";
import { normalizeMemoTextId } from "./memo";
import { WARNING_MESSAGES, filterWarningsBySeverity } from "./warnings";

// Stellar StrKeys contain printable ASCII only. Strip Unicode characters that
// cannot be rendered (category C), line/paragraph separators, and default-
// ignorable code points such as zero-width spaces, bidi controls, variation
// selectors, and byte-order marks. Surrounding Unicode whitespace is trimmed
// separately; printable characters inside the address remain invalid input.
const HIDDEN_OR_NON_PRINTABLE =
  /[\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/gu;

const HEX_HASH_REGEX = /^[0-9a-fA-F]{64}$/;
const DIGITS_ONLY = /^\d+$/;

function sanitizeDestination(destination: string): {
  destination: string;
  modified: boolean;
} {
  const sanitized = destination.replace(HIDDEN_OR_NON_PRINTABLE, "").trim();
  return { destination: sanitized, modified: sanitized !== destination };
}

function filterBySeverity(
  warnings: Warning[],
  minSeverity: WarningSeverity
): Warning[] {
  return filterWarningsBySeverity(warnings, minSeverity);
}

export class ExtractRoutingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExtractRoutingError";
    Object.setPrototypeOf(this, ExtractRoutingError.prototype);
  }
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
export function extractRouting(
  input: RoutingInput,
  config?: { allowHashRouting?: boolean }
): RoutingResult {
  const rawDestination =
    typeof input?.destination === "string" ? input.destination : "";

  const sanitized = sanitizeDestination(rawDestination);
  const destination = sanitized.destination;

  const minSeverity = input?.minSeverityLevel ?? "info";
  const sanitizationWarnings: Warning[] = sanitized.modified
    ? [
        {
          code: "SANITIZED_HIDDEN_CHARS",
          severity: "info",
          message: WARNING_MESSAGES.SANITIZED_HIDDEN_CHARS,
        },
      ]
    : [];

  if (input.sourceAccount) {
    try {
      const source = parse(input.sourceAccount);
      if (source.kind === "C") {
        const warnings: Warning[] = [
          ...sanitizationWarnings,
          {
            code: "CONTRACT_SENDER_DETECTED",
            severity: "info",
            message: WARNING_MESSAGES.CONTRACT_SENDER_DETECTED,
          },
        ];
        return {
          destinationBaseAccount: null,
          routingId: null,
          routingSource: "none",
          warnings: filterBySeverity(warnings, minSeverity),
        };
      }
    } catch {
      // Ignore source account parsing errors for routing extraction
    }
  }

  const parsed = parse(destination);

  if (parsed.kind === "invalid") {
    return {
      destinationBaseAccount: null,
      routingId: null,
      routingSource: "none",
      warnings: filterBySeverity(sanitizationWarnings, minSeverity),
      destinationError: {
        code: parsed.error.code,
        message: parsed.error.message,
      },
    };
  }

  if (parsed.kind === "C") {
    const warnings: Warning[] = [
      ...sanitizationWarnings,
      ...parsed.warnings,
    ];

    warnings.push({
      code: "INVALID_DESTINATION",
      severity: "error",
      message: "C address is not a valid destination",
      context: {
        destinationKind: "C",
      },
    });

    return {
      destinationBaseAccount: null,
      routingId: null,
      routingSource: "none",
      warnings: filterBySeverity(warnings, minSeverity),
    };
  }

  if (parsed.kind === "M") {
    const warnings: Warning[] = [
      ...sanitizationWarnings,
      ...parsed.warnings,
    ];

    if (
      input.memoType === "id" ||
      (input.memoType === "text" && DIGITS_ONLY.test(input.memoValue ?? ""))
    ) {
      warnings.push({
        code: "MEMO_PRESENT_WITH_MUXED",
        severity: "warn",
        message:
          "Routing ID found in both M-address and Memo. M-address ID takes precedence.",
      });
    } else if (input.memoType !== "none") {
      warnings.push({
        code: "MEMO_IGNORED_FOR_MUXED",
        severity: "info",
        message:
          "Memo present with M-address. Any potential routing ID in memo is ignored.",
      });
    }

    return {
      destinationBaseAccount: parsed.baseG,
      routingId: parsed.muxedId.toString(),
      routingSource: "muxed",
      warnings: filterBySeverity(warnings, minSeverity),
    };
  }

  let routingId: string | null = null;
  let routingSource: "none" | "memo" = "none";
  const warnings: Warning[] = [
    ...sanitizationWarnings,
    ...parsed.warnings,
  ];

  if (input.memoType === "id") {
    const rawValue = input.memoValue ?? "";
    const norm = normalizeMemoTextId(rawValue);

    if (norm.normalized) {
      // Explicit bigint parsing for MEMO_ID to avoid Number precision issues.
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
        message: "MEMO_ID was empty, non-numeric, or exceeded uint64 max.",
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
        message: "MEMO_TEXT was not a valid numeric uint64.",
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
        message: `Memo type ${input.memoType} must be a 32-byte hex string for routing.`,
      });
    } else {
      warnings.push({
        code: "UNSUPPORTED_MEMO_TYPE",
        severity: "warn",
        message: `Memo type ${input.memoType} is not supported for routing.`,
        context: { memoType: input.memoType },
      });
    }
  } else if (input.memoType !== "none") {
    warnings.push({
      code: "UNSUPPORTED_MEMO_TYPE",
      severity: "warn",
      message: `Unrecognized memo type: ${input.memoType}`,
      context: { memoType: "unknown" },
    });
  }

  return {
    destinationBaseAccount: parsed.address,
    routingId,
    routingSource,
    warnings: filterBySeverity(warnings, minSeverity),
  };
}
