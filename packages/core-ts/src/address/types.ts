import type { ErrorCode } from "./errors";
export type AddressKind = "G" | "M" | "C";

/**
 * Severity levels for validation warnings.
 * Used with `minSeverityLevel` to filter warnings by importance.
 */
export type WarningSeverity = "info" | "warn" | "error";

/** Every severity level, ordered from least to most severe. */
export const WARNING_SEVERITIES: readonly WarningSeverity[] = Object.freeze([
  "info",
  "warn",
  "error",
] as const);

export type WarningCode =
  | "NON_CANONICAL_ADDRESS"
  | "NON_CANONICAL_ROUTING_ID"
  | "MEMO_IGNORED_FOR_MUXED"
  | "MEMO_PRESENT_WITH_MUXED"
  | "CONTRACT_SENDER_DETECTED"
  | "MEMO_TEXT_UNROUTABLE"
  | "MEMO_ID_INVALID_FORMAT"
  | "UNSUPPORTED_MEMO_TYPE"
  | "INVALID_DESTINATION"
  | "MISSING_REQUIRED_MEMO"
  | "SANITIZED_HIDDEN_CHARS";

export type Warning =
  | {
      code: "NON_CANONICAL_ADDRESS" | "NON_CANONICAL_ROUTING_ID";
      severity: "warn";
      message: string;
      normalization: {
        original: string;
        normalized: string;
      };
    }
  | {
      code: "INVALID_DESTINATION";
      severity: "error";
      message: string;
      context: {
        destinationKind: "C";
      };
    }
  | {
      code: "UNSUPPORTED_MEMO_TYPE";
      severity: "warn";
      message: string;
      context: {
        memoType: "hash" | "return" | "unknown";
      };
    }
  | {
      code: "SANITIZED_HIDDEN_CHARS";
      severity: "info";
      message: string;
    }
  | {
      code: Exclude<
        WarningCode,
        | "NON_CANONICAL_ADDRESS"
        | "NON_CANONICAL_ROUTING_ID"
        | "INVALID_DESTINATION"
        | "UNSUPPORTED_MEMO_TYPE"
        | "MISSING_REQUIRED_MEMO"
        | "SANITIZED_HIDDEN_CHARS"
      >;
      severity: "info" | "warn" | "error";
      message: string;
    }
  | {
      code: "MISSING_REQUIRED_MEMO";
      severity: "error";
      message: string;
    };

export type Address =
  | {
      kind: "G";
      address: string;
      warnings: Warning[];
    }
  | {
      kind: "M";
      address: string;
      baseG: string;
      muxedId: bigint;
      warnings: Warning[];
    }
  | {
      kind: "C";
      address: string;
      warnings: Warning[];
    };

export type ParseResult =
  | Address
  | {
      kind: "invalid";
      error: {
        code: ErrorCode;
        input: string;
        message: string;
      };
    };

export type { ErrorCode } from "./errors";
