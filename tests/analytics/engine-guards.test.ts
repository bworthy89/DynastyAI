import { describe, it, expect } from "vitest";
import { analyzeFromProvider } from "../../src/analytics/engine.js";
import type { RecordProvider } from "../../src/parser/source.js";

describe("analyzeFromProvider guards", () => {
  it("throws a descriptive error (not a raw TypeError) when the season table is empty", () => {
    const empty: RecordProvider = { records: () => [], refRecord: () => null };
    expect(() => analyzeFromProvider(empty)).toThrow(/season/i);
  });
});
