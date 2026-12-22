import type { ErrorCode } from "./errors";
export type AddressKind = "G" | "M" | "C";

export type Address =
  | {
      kind: "G";
      address: string;
    }
  | {
      kind: "M";
      address: string;
      baseG: string;
      muxedId: bigint;
    }
  | {
      kind: "C";
      address: string;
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
