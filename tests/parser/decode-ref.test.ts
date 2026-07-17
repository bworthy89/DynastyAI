import { describe, it, expect } from "vitest";
import { decodeRef } from "../../src/parser/decode-ref.js";

describe("decodeRef", () => {
  it("decodes [15-bit tableId][17-bit row]", () => {
    // Player tableId 4244; row 7817 -> confirmed real ref from the save
    expect(decodeRef("00100001001010000001111010001001")).toEqual({ tableId: 4244, row: 7817 });
  });
  it("returns null for the all-zero (null) ref", () => {
    expect(decodeRef("00000000000000000000000000000000")).toBeNull();
  });
  it("returns null for malformed input", () => {
    expect(decodeRef("not-binary")).toBeNull();
    expect(decodeRef("")).toBeNull();
  });
});
