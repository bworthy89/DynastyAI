import { app } from "electron";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { CostJournal } from "../src/analytics/cost-journal.js";

// Disk persistence for the week-to-week cost journal, keyed by dynasty (team name),
// under the app's own userData dir. Read-only toward the game save; this is the
// app's own record of observed action costs so it can self-verify assumed ones
// across weeks. Mirrors recruit-memory-store.ts.

const DIR = () => join(app.getPath("userData"), "cost-journal");

const slug = (team: string): string =>
  team.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "dynasty";

function file(team: string): string {
  return join(DIR(), `${slug(team)}.json`);
}

/** Load a dynasty's cost journal (empty if none / unreadable). */
export function loadCostJournal(team: string): CostJournal {
  try {
    const path = file(team);
    if (!existsSync(path)) return { weeks: {} };
    const parsed = JSON.parse(readFileSync(path, "utf8")) as CostJournal;
    return parsed && typeof parsed === "object" && parsed.weeks ? parsed : { weeks: {} };
  } catch {
    return { weeks: {} };
  }
}

/** Persist a dynasty's cost journal. Best-effort: a write failure never breaks
 *  analysis — the app just loses cross-week cost samples that refresh. */
export function saveCostJournal(team: string, journal: CostJournal): void {
  try {
    const dir = DIR();
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(file(team), JSON.stringify(journal), "utf8");
  } catch {
    // ignore — the journal is a convenience layer, not load-bearing
  }
}
