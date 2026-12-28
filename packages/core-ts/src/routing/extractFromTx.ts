import { FeeBumpTransaction, TransactionBuilder } from "@stellar/stellar-sdk";
import { extractRouting, type RoutingInput, type RoutingResult, type SeverityLevel } from "./extract";

export interface TxRoutingResult {
  operationIndex: number;
  operationType: string;
  routing: RoutingResult;
}

export interface ExtractAllRoutingFromTxOptions {
  allowHashRouting?: boolean;
  minSeverityLevel?: SeverityLevel;
  networkPassphrase?: string;
}

type HorizonLikeOperation = {
  type?: string;
  type_i?: number;
  destination?: string;
  to?: string;
  [key: string]: unknown;
};

type HorizonLikeTransaction = {
  memo_type?: string;
  memo?: string | null;
  operations?: HorizonLikeOperation[];
  envelope_xdr?: string;
  envelopeXdr?: string;
  [key: string]: unknown;
};

const PAYMENT_OP_TYPES = new Set([
  "payment",
  "pathPaymentStrictReceive",
  "path_payment_strict_receive",
  "pathPaymentStrictSend",
  "path_payment_strict_send",
]);

function normalizeOpType(type: string): string {
  switch (type) {
    case "path_payment_strict_receive":
      return "pathPaymentStrictReceive";
    case "path_payment_strict_send":
      return "pathPaymentStrictSend";
    default:
      return type;
  }
}

function routingFrom(
  destination: string,
  memoType: string | undefined,
  memoValue: string | null | undefined,
  options?: ExtractAllRoutingFromTxOptions,
): RoutingResult {
  const input: RoutingInput = {
    destination,
    memoType: memoType ?? "none",
    memoValue: memoValue ?? undefined,
    allowHashRouting: options?.allowHashRouting,
    minSeverityLevel: options?.minSeverityLevel,
  };
  return extractRouting(input);
}

function extractFromHorizonRecord(
  tx: HorizonLikeTransaction,
  options?: ExtractAllRoutingFromTxOptions,
): TxRoutingResult[] {
  const memoType = tx.memo_type;
  const memoValue = tx.memo ?? undefined;
  const operations = Array.isArray(tx.operations) ? tx.operations : [];
  const out: TxRoutingResult[] = [];

  operations.forEach((op, operationIndex) => {
    const rawType = String(op.type ?? "");
    if (!PAYMENT_OP_TYPES.has(rawType)) return;
    const destination = String(op.destination ?? op.to ?? "");
    out.push({
      operationIndex,
      operationType: normalizeOpType(rawType),
      routing: routingFrom(destination, memoType, memoValue, options),
    });
  });

  return out;
}

function memoFromXdr(tx: any): { memoType: string; memoValue?: string } {
  const memo = tx.memo;
  if (!memo || typeof memo.type !== "string") return { memoType: "none" };
  switch (memo.type) {
    case "id":
      return { memoType: "id", memoValue: String(memo.value) };
    case "text":
      return { memoType: "text", memoValue: String(memo.value) };
    case "hash":
      return {
        memoType: "hash",
        memoValue: Buffer.from(memo.value as Uint8Array).toString("hex"),
      };
    case "return":
      return {
        memoType: "return",
        memoValue: Buffer.from(memo.value as Uint8Array).toString("hex"),
      };
    default:
      return { memoType: "none" };
  }
}

function opTypeAndDestination(op: any): { type: string; destination: string } | null {
  const type = String(op?.type ?? "");
  if (type === "payment") {
    return { type, destination: String(op.destination ?? "") };
  }
  if (type === "pathPaymentStrictReceive") {
    return { type, destination: String(op.destination ?? "") };
  }
  if (type === "pathPaymentStrictSend") {
    return { type, destination: String(op.destination ?? "") };
  }
  return null;
}

export function extractAllRoutingFromTx(
  input: string | HorizonLikeTransaction,
  options?: ExtractAllRoutingFromTxOptions,
): TxRoutingResult[] {
  if (typeof input === "string") {
    try {
      const parsed = TransactionBuilder.fromXDR(
        input,
        options?.networkPassphrase ?? "Public Global Stellar Network ; September 2015",
      );
      const tx = parsed instanceof FeeBumpTransaction ? parsed.innerTransaction : (parsed as any);
      const memo = memoFromXdr(tx);
      const operations = Array.isArray(tx.operations) ? tx.operations : [];
      const out: TxRoutingResult[] = [];
      operations.forEach((op: any, operationIndex: number) => {
        const info = opTypeAndDestination(op);
        if (!info) return;
        out.push({
          operationIndex,
          operationType: info.type,
          routing: routingFrom(info.destination, memo.memoType, memo.memoValue, options),
        });
      });
      return out;
    } catch {
      return [];
    }
  }

  // Horizon record may include envelope_xdr; prefer operations if present.
  if (Array.isArray(input.operations)) {
    return extractFromHorizonRecord(input, options);
  }
  const xdr = input.envelope_xdr ?? input.envelopeXdr;
  if (typeof xdr === "string" && xdr.trim()) {
    return extractAllRoutingFromTx(xdr, options);
  }
  return extractFromHorizonRecord(input, options);
}
