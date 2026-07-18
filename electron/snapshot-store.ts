import { app } from "electron";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Snapshot } from "../src/analytics/snapshot.js";

// Per-dynasty week history, persisted as JSON under the app's own userData dir.
// This is the ONLY thing the app writes — the game save is always read-only.
// Dynasty key = the user's team name (pragmatic: two concurrent dynasties with
// the same team would share history; acceptable for v1).

const DIR = () => join(app.getPath("userData"), "snapshots");

const slug = (team: string): string =>
  team.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "dynasty";

function file(team: string): string {
  return join(DIR(), `${slug(team)}.json`);
}

/** Load the stored week history for a dynasty (empty if none / unreadable). */
export function loadHistory(team: string): Snapshot[] {
  try {
    const path = file(team);
    if (!existsSync(path)) return [];
    const parsed = JSON.parse(readFileSync(path, "utf8")) as { snapshots?: Snapshot[] };
    return Array.isArray(parsed.snapshots) ? parsed.snapshots : [];
  } catch {
    return []; // a corrupt store is treated as no history rather than a hard failure
  }
}

/** Persist the (already trimmed) week history for a dynasty. Best-effort: a write
 *  failure never breaks analysis — the briefing just loses week-over-week memory. */
export function saveHistory(team: string, snapshots: Snapshot[]): void {
  try {
    const dir = DIR();
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(file(team), JSON.stringify({ team, snapshots }, null, 2), "utf8");
  } catch {
    // ignore — snapshots are a convenience layer, not load-bearing for analysis
  }
}
