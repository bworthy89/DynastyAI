import { describe, it, expect } from "vitest";
import { formatStage } from "../../src/domain/normalize-season.js";

describe("formatStage", () => {
  it("maps the Madden-engine stage enum to college-football labels", () => {
    expect(formatStage("NFLSeason")).toBe("Regular Season"); // the NFL leftover the user saw
    expect(formatStage("PreSeason")).toBe("Preseason");
    expect(formatStage("OffSeason")).toBe("Offseason");
    expect(formatStage("BowlSeason")).toBe("Bowl Season");
    expect(formatStage("NationalChampionship")).toBe("National Championship");
  });

  it("strips any NFL prefix and prettifies an unrecognized stage", () => {
    expect(formatStage("NFLPlayoffs")).toBe("Playoffs");
    expect(formatStage("SomeNewStage")).toBe("Some New Stage");
  });

  it("stays classifyStage-compatible (regular season still contains 'season')", () => {
    expect(formatStage("NFLSeason").toLowerCase()).toContain("season");
  });

  it("tolerates empty / odd input", () => {
    expect(formatStage("")).toBe("");
  });
});
