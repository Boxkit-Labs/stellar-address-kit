import { describe, it, expect } from "vitest";
import { parse } from "./parse";
import { ErrorCode } from "./errors";

const VALID_G =
  "GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H";
const VALID_C =
  "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM";
const VALID_M =
  "MBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OAAAAAAAAAAAPOGVY";

/** Asserts parse(input) returns the structured invalid variant with the code. */
function expectParseCode(input: string, code: ErrorCode): void {
  const result = parse(input);
  expect(result.kind).toBe("invalid");
  if (result.kind === "invalid") {
    expect(result.error.code).toBe(code);
    expect(result.error.input).toBe(input);
    expect(typeof result.error.message).toBe("string");
  }
}

describe("parse", () => {
  describe("G addresses", () => {
    it("should parse a valid G address", () => {
      const result = parse(VALID_G);
      expect(result.kind).toBe("G");
      if (result.kind === "G") expect(result.address).toBe(VALID_G);
    });

    it("should normalize lowercase G address to uppercase", () => {
      const address =
        "gbrpyhil2ci3fnq4bxlfmndlfjunpu2hy3zmfshonuceoasw7qc7ox2h";
      const result = parse(address);
      expect(result.kind).toBe("G");
      if (result.kind === "G") {
        expect(result.address).toBe(address.toUpperCase());
        expect(result.warnings[0]?.code).toBe("NON_CANONICAL_ADDRESS");
      }
    });

    it("should parse a valid G address with mixed case", () => {
      const address =
        "GbRpYhIl2Ci3FnQ4BxLfMnDlFjUnPu2Hy3ZmFsHoNuCeOaSw7Qc7Ox2H";
      const result = parse(address);
      expect(result.kind).toBe("G");
      if (result.kind === "G") {
        expect(result.address).toBe(address.toUpperCase());
      }
    });
  });

  describe("M addresses", () => {
    it("should parse a valid M address and decode baseG and muxedId", () => {
      const result = parse(VALID_M);
      expect(result.kind).toBe("M");
      if (result.kind === "M") {
        expect(result.address).toBe(VALID_M);
        expect(result.baseG).toBe(VALID_G);
        expect(result.muxedId).toBe(123n);
      }
    });

    it("should parse M address with large muxedId (2^53+1 canary)", () => {
      const mAddress =
        "MBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OABAAAAAAAAAAGTO2";
      const result = parse(mAddress);
      expect(result.kind).toBe("M");
      if (result.kind === "M") {
        expect(result.muxedId).toBe(9007199254740993n);
        expect(result.baseG).toBe(VALID_G);
      }
    });

    it("should parse M address with max uint64 muxedId", () => {
      const mAddress =
        "MBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7P7777777777776IDK";
      const result = parse(mAddress);
      expect(result.kind).toBe("M");
      if (result.kind === "M") {
        expect(result.muxedId).toBe(18446744073709551615n);
        expect(result.baseG).toBe(VALID_G);
      }
    });

    it("should normalize lowercase M address to uppercase", () => {
      const mAddress =
        "mbrpyhil2ci3fnq4bxlfmndlfjunpu2hy3zmfshonuceoasw7qc7oaaaaaaaaaaapogvy";
      const result = parse(mAddress);
      expect(result.kind).toBe("M");
      if (result.kind === "M") {
        expect(result.address).toBe(mAddress.toUpperCase());
        expect(result.baseG).toBeDefined();
        expect(result.muxedId).toBeDefined();
      }
    });

    it("should parse M address with muxedId of 0", () => {
      const mAddress =
        "MBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OAAAAAAAAAAAABYZG";
      const result = parse(mAddress);
      expect(result.kind).toBe("M");
      if (result.kind === "M") {
        expect(result.muxedId).toBe(0n);
        expect(result.baseG).toBe(VALID_G);
      }
    });
  });

  describe("C addresses", () => {
    it("should parse a valid C address", () => {
      const result = parse(VALID_C);
      expect(result.kind).toBe("C");
      if (result.kind === "C") expect(result.address).toBe(VALID_C);
    });

    it("should normalize lowercase C address to uppercase", () => {
      const address =
        "caaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaad2km";
      const result = parse(address);
      expect(result.kind).toBe("C");
      if (result.kind === "C") expect(result.address).toBe(address.toUpperCase());
    });
  });

  describe("error classification", () => {
    describe("REJECTED_SEED_KEY", () => {
      it("should reject a seed key (S prefix)", () => {
        expectParseCode(
          "SBZVMB74W5CWLWHLMIUBJD3JXWQGBU4QSI6YZFG5CKJLQX5YFZZXCVQN",
          "REJECTED_SEED_KEY"
        );
      });

      it("should reject a lowercase seed key", () => {
        expectParseCode(
          "sbzvmb74w5cwlwhlmiubjd3jxwqgbu4qsi6yzfg5ckjlqx5yfzzxcvqn",
          "REJECTED_SEED_KEY"
        );
      });

      it("should reject a bare S string", () => {
        expectParseCode("S", "REJECTED_SEED_KEY");
      });
    });

    describe("FEDERATION_ADDRESS_NOT_SUPPORTED", () => {
      it("should reject a federation address", () => {
        expectParseCode("alice*stellar.org", "FEDERATION_ADDRESS_NOT_SUPPORTED");
      });

      it("should reject an uppercase federation address", () => {
        expectParseCode("BOB*EXAMPLE.COM", "FEDERATION_ADDRESS_NOT_SUPPORTED");
      });
    });

    describe("INVALID_LENGTH", () => {
      it("should report a single-character G address", () => {
        expectParseCode("G", "INVALID_LENGTH");
      });

      it("should report a truncated G address", () => {
        expectParseCode(VALID_G.slice(0, 55), "INVALID_LENGTH");
      });

      it("should report a G address with an extra character", () => {
        expectParseCode(`${VALID_G}H`, "INVALID_LENGTH");
      });

      it("should report a truncated C address", () => {
        expectParseCode(VALID_C.slice(0, 40), "INVALID_LENGTH");
      });

      it("should report a truncated M address", () => {
        expectParseCode(VALID_M.slice(0, 68), "INVALID_LENGTH");
      });

      it("should report an M-prefixed string of G length", () => {
        expectParseCode(`M${VALID_G.slice(1)}`, "INVALID_LENGTH");
      });
    });

    describe("INVALID_BASE32", () => {
      it("should report a G address containing 0", () => {
        expectParseCode(`${VALID_G.slice(0, -1)}0`, "INVALID_BASE32");
      });

      it("should report a G address containing 1", () => {
        expectParseCode(
          "GBRPYHIL2C13FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H",
          "INVALID_BASE32"
        );
      });

      it("should report a G address containing an embedded space", () => {
        expectParseCode(
          `${VALID_G.slice(0, 25)} ${VALID_G.slice(26)}`,
          "INVALID_BASE32"
        );
      });

      it("should report an M address containing a non-Base32 character", () => {
        expectParseCode(`${VALID_M.slice(0, -1)}#`, "INVALID_BASE32");
      });
    });

    describe("INVALID_CHECKSUM", () => {
      it("should report a G address with a bad checksum", () => {
        expectParseCode(
          "GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2X",
          "INVALID_CHECKSUM"
        );
      });

      it("should report a C address with a bad checksum", () => {
        expectParseCode(
          "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KN",
          "INVALID_CHECKSUM"
        );
      });

      it("should report an M address with a bad checksum", () => {
        expectParseCode(
          "MBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OAAAAAAAAAAAPOGVZ",
          "INVALID_CHECKSUM"
        );
      });
    });

    describe("UNKNOWN_PREFIX", () => {
      it("should report a non-address string", () => {
        expectParseCode("INVALID_ADDRESS", "UNKNOWN_PREFIX");
      });

      it("should report an empty string", () => {
        expectParseCode("", "UNKNOWN_PREFIX");
      });

      it("should report a correctly sized string with a wrong prefix", () => {
        expectParseCode("X".repeat(56), "UNKNOWN_PREFIX");
      });
    });
  });

  describe("never throws on arbitrary strings", () => {
    it.each([
      "",
      "G",
      "not_an_address_at_all",
      ` ${VALID_G} `,
      "not_an_address_at_all",
      "X".repeat(56),
    ])("returns a structured result for %j", (input) => {
      expect(() => parse(input)).not.toThrow();
      const result = parse(input);
      expect(result.kind).toBe("invalid");
    });
  });
});
