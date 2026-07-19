import { app } from "electron";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { RecruitMemory } from "../src/analytics/recruit-memory.js";

// Disk persistence for the week-to-week recruiting memory, keyed by dynasty (team
// name), under the app's own userData dir. Read-only toward the game save; this is
// the app's own journal so the recruiting board keeps continuity across refreshes
// and restarts. Mirrors snapshot-store.ts.

const DIR = () => join(app.getPath("userData"), "recruit-memory");

const slug = (team: string): string =>
  team.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "dynasty";

function file(team: string): string {
  return join(DIR(), `${slug(team)}.json`);
}

/** Load a dynasty's recruiting memory (empty if none / unreadable). */
export function loadRecruitMemory(team: string): RecruitMemory {
  try {
    const path = file(team);
    if (!existsSync(path)) return { weeks: {} };
    const parsed = JSON.parse(readFileSync(path, "utf8")) as RecruitMemory;
    return parsed && typeof parsed === "object" && parsed.weeks ? parsed : { weeks: {} };
  } catch {
    return { weeks: {} };
  }
}

/** Persist a dynasty's recruiting memory. Best-effort: a write failure never breaks
 *  analysis — the board just loses cross-week memory that refresh. */
export function saveRecruitMemory(team: string, memory: RecruitMemory): void {
  try {
    const dir = DIR();
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(file(team), JSON.stringify(memory), "utf8");
  } catch {
    // ignore — memory is a convenience layer, not load-bearing
  }
}
