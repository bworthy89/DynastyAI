import { describe, it, expect } from "vitest";
import { proseNumbers } from "../../src/ai/guardrail.js";

describe("proseNumbers", () => {
  it("captures digit figures", () => {
    expect(proseNumbers("a 92 overall in the top 25")).toEqual([92, 25]);
  });
  it("captures spelled-out numbers (four and up) as their value", () => {
    expect(proseNumbers("a dozen recruits, one ninety-overall gem")).toEqual(expect.arrayContaining([12, 90]));
  });
  it("ignores one/two/three (ordinary structural prose, not fabricated stats)", () => {
    expect(proseNumbers("one of two or three options")).toEqual([]);
  });
  it("does not false-match a number word hidden inside another word", () => {
    expect(proseNumbers("fortitude and tension")).toEqual([]); // not "forty"/"ten"
  });
});
