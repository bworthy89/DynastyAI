import { describe, it, expect } from "vitest";
import { starterQuality, depthAdequacy, backupQuality, futureOutlook } from "../../src/analytics/subscores.js";
import type { Player } from "../../src/domain/types.js";

const mk = (overall: number, schoolYear: Player["schoolYear"] = "Junior", dev: Player["dev"] = "Normal"): Player =>
  ({ row: 0, firstName: "x", lastName: "y", position: "WR", overall, schoolYear, redshirt: "Eligible", dev });

describe("subscores", () => {
  it("starterQuality averages quality of the top `starters` by OVR", () => {
    // curve (ovr-65)*4: top 3 = 90,80,70 -> quality 100,60,20 -> avg 60
    const s = starterQuality([mk(60), mk(90), mk(70), mk(80)], 3);
    expect(Math.round(s)).toBe(60);
  });
  it("depthAdequacy counts only quality bodies (>= replacement OVR) vs target, penalized below starter count", () => {
    const nine = Array.from({ length: 9 }, () => mk(75)); // 9 quality bodies, target 9
    expect(depthAdequacy(nine, { starters: 5, target: 9 })).toBe(100);
    const thin = [mk(75), mk(75), mk(75)]; // only 3 bodies, below 5 starters
    expect(depthAdequacy(thin, { starters: 5, target: 9 })).toBeLessThan(40);
    // 9 raw bodies but 7 are below replacement (60) -> only 2 quality bodies -> 2/9 -> ~22
    const padded = [mk(75), mk(75), ...Array.from({ length: 7 }, () => mk(60))];
    expect(depthAdequacy(padded, { starters: 5, target: 9 })).toBeLessThan(40);
  });
  it("backupQuality scores the tier behind the starters", () => {
    // starters=1 -> backups are ranks 2..target; here just the 70 -> quality 20 under (ovr-65)*4
    expect(Math.round(backupQuality([mk(90), mk(70)], 1, 3))).toBe(20);
    expect(backupQuality([mk(90)], 1, 3)).toBe(0); // no backups at all
  });
  it("futureOutlook penalizes senior-heavy groups and rewards young dev talent", () => {
    const allSeniors = [mk(80, "Senior"), mk(80, "Senior")];
    const youngStuds = [mk(80, "Freshman", "College_Star"), mk(80, "Sophomore", "College_Impact")];
    expect(futureOutlook(youngStuds)).toBeGreaterThan(futureOutlook(allSeniors));
  });
});
