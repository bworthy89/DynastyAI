import { describe, it, expect } from "vitest";
import { parseRecruitStage, flipGuidance } from "../../src/analytics/recruiting.js";

// Enum values verified against a real CFB27 save (preseason autosave): every
// board recruit reads "Top10", with a lone "Invalid". The narrowed stages
// (Top5/Top3/verbal/hard/signed) can't appear until in-season, so their exact
// spelling stays permissive — but the TopN pattern and baseline are confirmed.

describe("parseRecruitStage — normalize the CFB27 commitment funnel", () => {
  it("maps the confirmed 'Top10' baseline and the TopN narrowing stages", () => {
    expect(parseRecruitStage("Top10")).toBe("top10"); // verified real initial stage
    expect(parseRecruitStage("Top5")).toBe("top5");
    expect(parseRecruitStage("Top3")).toBe("top3");
  });

  it("maps commit stages, treating early-access 'Soft Commit' as verbal", () => {
    expect(parseRecruitStage("VERBAL_COMMIT")).toBe("verbal");
    expect(parseRecruitStage("SOFT_COMMIT")).toBe("verbal");
    expect(parseRecruitStage("HARD_COMMIT")).toBe("hard");
    expect(parseRecruitStage("SIGNED")).toBe("signed");
  });

  it("maps the real CFB27 enum spellings, including the contested 'Battle' stage", () => {
    // Verified against schema 468: Top10/Top5/Top3/Battle/SoftCommitted/HardCommitted/Signed
    expect(parseRecruitStage("Battle")).toBe("battle");
    expect(parseRecruitStage("SoftCommitted")).toBe("verbal");
    expect(parseRecruitStage("HardCommitted")).toBe("hard");
    expect(parseRecruitStage("Signed")).toBe("signed");
  });

  it("treats the guide's 'Open' label as the Top 10 baseline", () => {
    expect(parseRecruitStage("OPEN")).toBe("top10");
  });

  it("degrades to 'unknown' for the real 'Invalid' value and anything unrecognized", () => {
    expect(parseRecruitStage("Invalid")).toBe("unknown"); // verified real value
    expect(parseRecruitStage("")).toBe("unknown");
    expect(parseRecruitStage(undefined)).toBe("unknown");
    expect(parseRecruitStage(3)).toBe("unknown"); // never map a bare ordinal to a stage
    expect(parseRecruitStage("WHATEVER")).toBe("unknown");
  });
});

describe("flipGuidance — is this recruit lockable, protectable, or contestable", () => {
  it("marks a hard commit or signed recruit as locked", () => {
    expect(flipGuidance("hard", false).locked).toBe(true);
    expect(flipGuidance("signed", true).locked).toBe(true);
  });

  it("a verbal you lead is protectable to Early Signing Day (not locked)", () => {
    const g = flipGuidance("verbal", true);
    expect(g.locked).toBe(false);
    expect(g.note).toMatch(/Signing Day/i);
  });

  it("a verbal you trail is contestable — you must out-earn before ESD", () => {
    const g = flipGuidance("verbal", false);
    expect(g.locked).toBe(false);
    expect(g.note).toMatch(/out-earn|flip/i);
  });

  it("the Top 10 baseline and unknown are neither locked nor flagged (no per-row noise)", () => {
    expect(flipGuidance("top10", true).locked).toBe(false);
    expect(flipGuidance("top10", true).note).toBe("");
    expect(flipGuidance("unknown", true).note).toBe("");
  });
});
