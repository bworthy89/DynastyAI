import { describe, it, expect } from "vitest";
import { buildTableIndex } from "../../src/parser/table-resolver.js";

const FIXTURE = "tests/fixtures/save-export";
const PLAYER_UID = 1612938518, TEAM_UID = 3359508968, SEASON_UID = 3123991521;

describe("buildTableIndex", () => {
  const idx = buildTableIndex(FIXTURE);

  it("finds a table by its stable uniqueId, not its name", () => {
    const player = idx.byUniqueId(PLAYER_UID);
    expect(player.file).toMatch(/0148_Player\.json$/);
    expect(player.tableId).toBe(4244);
  });
  it("disambiguates same-named Team tables by uniqueId", () => {
    expect(idx.byUniqueId(TEAM_UID).file).toMatch(/Team\.json$/);
  });
  it("resolves SeasonInfo", () => {
    expect(idx.byUniqueId(SEASON_UID).tableId).toBe(4141);
  });
  it("throws a clear error for an unknown uniqueId", () => {
    expect(() => idx.byUniqueId(999999999)).toThrow(/uniqueId 999999999/);
  });
  it("tryByUniqueId returns the location for a known id and undefined for an unknown one", () => {
    expect(idx.tryByUniqueId(PLAYER_UID)?.tableId).toBe(4244);
    expect(idx.tryByUniqueId(999999999)).toBeUndefined();
  });
});
