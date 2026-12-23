import { describe, expect, it } from "vitest";
import {
  Account,
  Asset,
  Keypair,
  Memo,
  Networks,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { extractAllRoutingFromTx } from "./extractFromTx";

const G = "GAYCUYT553C5LHVE2XPW5GMEJT4BXGM7AHMJWLAPZP53KJO7EIQADRSI";

describe("extractAllRoutingFromTx", () => {
  it("extracts payment routing from a Horizon-like transaction record", () => {
    const out = extractAllRoutingFromTx({
      memo_type: "id",
      memo: "42",
      operations: [
        { type: "payment", destination: G },
        { type: "manage_data", name: "x", value: "y" },
        { type: "path_payment_strict_receive", destination: G },
      ],
    });

    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({
      operationIndex: 0,
      operationType: "payment",
      routing: { destinationBaseAccount: G, routingId: "42", routingSource: "memo" },
    });
    expect(out[1]).toMatchObject({
      operationIndex: 2,
      operationType: "pathPaymentStrictReceive",
      routing: { destinationBaseAccount: G, routingId: "42", routingSource: "memo" },
    });
  });

  it("extracts routing from XDR and unwraps FeeBumpTransaction inner tx", () => {
    const source = Keypair.random();
    const innerWithMemo = new TransactionBuilder(new Account(source.publicKey(), "2"), {
      fee: "100",
      networkPassphrase: Networks.TESTNET,
    })
      .addMemo(Memo.id("7"))
      .addOperation(
        Operation.payment({
          destination: G,
          asset: Asset.native(),
          amount: "1",
        }),
      )
      .setTimeout(30)
      .build();
    innerWithMemo.sign(source);

    const feeSource = Keypair.random();
    const feeBump = TransactionBuilder.buildFeeBumpTransaction(
      feeSource.publicKey(),
      "200",
      innerWithMemo as any,
      Networks.TESTNET,
    );
    feeBump.sign(feeSource);

    const out = extractAllRoutingFromTx(feeBump.toXDR(), {
      networkPassphrase: Networks.TESTNET,
    });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      operationIndex: 0,
      operationType: "payment",
      routing: { destinationBaseAccount: G, routingId: "7", routingSource: "memo" },
    });
  });
});
