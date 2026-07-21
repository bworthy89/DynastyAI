import { describe, it, expect } from "vitest";
import { isGamePlayed } from "../../src/analytics/schedule.js";

// GameStatus real members (schema 468): Unscheduled / Unplayed / AwayWon / HomeWon
// / Tied / AwayScheduled / HomeScheduled / StatsReported / Invalid_. A game is
// "played" only in a terminal result state — the old `!== "Unplayed"` test wrongly
// counted scheduled/unscheduled games as played.

describe("isGamePlayed — only terminal result states count as played", () => {
  it("counts games with a result", () => {
    expect(isGamePlayed("AwayWon")).toBe(true);
    expect(isGamePlayed("HomeWon")).toBe(true);
    expect(isGamePlayed("Tied")).toBe(true);
    expect(isGamePlayed("StatsReported")).toBe(true);
  });

  it("does not count scheduled or unplayed games", () => {
    expect(isGamePlayed("Unplayed")).toBe(false);
    expect(isGamePlayed("AwayScheduled")).toBe(false);
    expect(isGamePlayed("HomeScheduled")).toBe(false);
    expect(isGamePlayed("Unscheduled")).toBe(false);
    expect(isGamePlayed("")).toBe(false);
  });
});
