import { describe, it, expect } from "vitest";
import { playerInjured } from "../../src/analytics/snapshot.js";
import type { Row } from "../../src/parser/load-table.js";

// InjuryStatus is a Madden-lineage enum whose real members are
// Injured / Uninjured / EarlyReturn / Undiagnosed (verified against schema 468 in
// node_modules and the FSU fixture). "Uninjured" is the healthy value — earlier
// code guessed "healthy"/"none"/"probable", none of which are real members, so it
// flagged healthy players as injured.

const player = (fields: Partial<Row>): Row => ({ _row: 0, _isEmpty: false, ...fields });

describe("playerInjured — read the real CFB27 InjuryStatus enum", () => {
  it("treats the real 'Uninjured' status as healthy", () => {
    expect(playerInjured(player({ InjuryStatus: "Uninjured" }))).toBe(false);
  });

  it("treats an empty/unset status as healthy", () => {
    expect(playerInjured(player({ InjuryStatus: "" }))).toBe(false);
  });

  it("flags a genuinely injured player", () => {
    expect(playerInjured(player({ InjuryStatus: "Injured" }))).toBe(true);
  });

  it("still respects the IR flag and injury duration regardless of status", () => {
    expect(playerInjured(player({ InjuryStatus: "Uninjured", IsInjuredReserve: true }))).toBe(true);
    expect(playerInjured(player({ InjuryStatus: "Uninjured", TotalInjuryDuration: 3 }))).toBe(true);
  });
});
