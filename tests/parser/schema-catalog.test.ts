import { describe, it, expect } from "vitest";
import { loadBundledSchema } from "../../src/parser/schema-catalog.js";

// The CFB27 table/field/enum schema ships inside madden-franchise
// (data/schemas/27/C27_*.gz — gzipped JSON). loadBundledSchema decompresses and
// indexes it so tests can assert the engine's field/enum assumptions against the
// exact schema the decoder uses. No save file needed — CI-friendly and offline.

describe("loadBundledSchema — index the CFB27 schema that ships in node_modules", () => {
  const schema = loadBundledSchema();

  it("exposes the real InjuryStatus enum members (Uninjured is a member; 'healthy' is not)", () => {
    const members = schema.enumMembers("Player", "InjuryStatus");
    expect(members).toContain("Uninjured");
    expect(members).toContain("Injured");
    expect(members).not.toContain("healthy"); // the value the old code assumed
  });

  it("knows which fields a table declares", () => {
    expect(schema.hasField("Player", "OverallRating")).toBe(true);
    expect(schema.hasField("Player", "SchoolYear")).toBe(true);
    expect(schema.hasField("Player", "NotARealFieldName")).toBe(false);
  });

  it("returns null enum members for a non-enum field", () => {
    expect(schema.enumMembers("Player", "OverallRating")).toBeNull();
  });
});
