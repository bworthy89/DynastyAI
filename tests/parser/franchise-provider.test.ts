import { describe, it, expect } from "vitest";
import { buildFranchiseProvider, readAllTables } from "../../src/parser/franchise-source.js";

// franchiseSaveProvider opens a raw .sav (not a CI fixture), but its row-mapping +
// reference-resolution logic is pure once the tables are read. buildFranchiseProvider
// is that pure core: given every already-read table, it must resolve a reference
// into ANY of them — not a hand-maintained allowlist — matching jsonFolderProvider.

// A madden-franchise-record-like fake: indexable by field name, with a .fields map
// and .index / .isEmpty, which is all extractRows reads.
const rec = (index: number, fields: Record<string, unknown>) => ({
  index,
  isEmpty: false,
  fields: Object.fromEntries(Object.keys(fields).map((k) => [k, {}])),
  ...fields,
});
const table = (uniqueId: number, tableId: number, records: unknown[]) => ({
  header: { uniqueId, tableId },
  records,
});

// Encode a reference the way the save does: 15-bit tableId + 17-bit rowIndex.
const ref = (tableId: number, row: number) =>
  tableId.toString(2).padStart(15, "0") + row.toString(2).padStart(17, "0");

describe("buildFranchiseProvider — resolve references into any table", () => {
  // Coach (uid 900, tableId 9) is NOT a table anyone would put on an allowlist here —
  // the point is it resolves anyway because it was read.
  const coach = table(900, 9, [rec(0, { LastName: "Norvell" }), rec(1, { LastName: "Golesh" })]);
  const teams = table(100, 5, [rec(0, { DisplayName: "FSU", HeadCoach: ref(9, 1) })]);
  const provider = buildFranchiseProvider([teams, coach]);

  it("returns a table's non-empty rows by uniqueId", () => {
    expect(provider.records(100).map((r) => r["DisplayName"])).toEqual(["FSU"]);
    expect(provider.records(900)).toHaveLength(2);
  });

  it("returns [] for a uniqueId that isn't present (parity with the JSON provider)", () => {
    expect(provider.records(4242)).toEqual([]);
  });

  it("resolves a reference into another table (row index → record)", () => {
    const row = provider.refRecord(ref(9, 1));
    expect(row?.["LastName"]).toBe("Golesh");
  });

  it("returns null for a null ref, a malformed ref, and a missing target row", () => {
    expect(provider.refRecord("0".repeat(32))).toBeNull();
    expect(provider.refRecord("not-a-ref")).toBeNull();
    expect(provider.refRecord(ref(9, 99))).toBeNull(); // no row 99 in the coach table
  });
});

describe("readAllTables — suppress madden-franchise's benign generic-schema notice", () => {
  const SCHEMA_MSG = "Schema doesn't exist for this table. Generating generic schema from table header...";
  // madden-franchise emits SCHEMA_MSG via console.warn (not console.log) inside
  // readRecords for tables absent from the bundled schema — reading all tables
  // surfaces it. It must not spam the app console; unrelated warns must pass through.
  const warnTable = (uniqueId: number, tableId: number, msg: string) => ({
    header: { uniqueId, tableId },
    records: [],
    readRecords: async () => {
      console.warn(msg);
    },
  });

  it("filters the generic-schema warning while letting other warnings through", async () => {
    const seen: string[] = [];
    const orig = console.warn;
    console.warn = (...a: unknown[]) => {
      seen.push(String(a[0]));
    };
    try {
      await readAllTables({
        tables: [warnTable(1, 1, SCHEMA_MSG), warnTable(2, 2, "a real warning")] as never,
      });
    } finally {
      console.warn = orig;
    }
    expect(seen.some((s) => s.startsWith("Schema doesn't exist for this table"))).toBe(false);
    expect(seen).toContain("a real warning");
  });
});
