import { app } from "electron";
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import type { AnalyzeResult } from "./api-types.js";

// Persistent analysis cache: the last AnalyzeResult for a save, fingerprinted by the
// file's mtime + size, so re-opening an UNCHANGED save skips the whole pass (parse +
// engine + LLM) and returns instantly. The moment the game rewrites the save (you
// sim / play), the fingerprint changes and the cache misses → a full re-analysis.
// Best-effort and read-only toward the game save; keyed under the app's userData.

// Bump on ANY change that alters the analysis OUTPUT for the same save — not just the
// AnalyzeResult SHAPE (new/renamed fields) but also its VALUES or ORDER (scoring,
// sorting, recommendation logic, …). Otherwise a cached result from before the change
// is still treated as fresh and served, hiding the new behavior on an unchanged save.
//   v2 (2026-07-20): GM tab now lists recruits in board order + action-dedup fix.
//   v3 (2026-07-20): available hours from the game's Assigned counter; pitches/visits read.
//   v4 (2026-07-21): available = Total − Assigned (stop subtracting future/uncosted visits).
const CACHE_VERSION = 4;

const DIR = () => join(app.getPath("userData"), "analysis-cache");
const keyFor = (savePath: string): string => createHash("sha256").update(savePath).digest("hex").slice(0, 16);
const file = (savePath: string): string => join(DIR(), `${keyFor(savePath)}.json`);

interface CacheEntry {
  version: number;
  mtimeMs: number;
  size: number;
  llmKey: boolean; // whether an LLM key was present when cached — flavor of the prose
  result: AnalyzeResult;
}

/** Cheap fingerprint of a save file — mtime + size, no file read. Null if unstattable. */
function fingerprint(savePath: string): { mtimeMs: number; size: number } | null {
  try {
    const s = statSync(savePath);
    return { mtimeMs: s.mtimeMs, size: s.size };
  } catch {
    return null;
  }
}

/** The cached analysis for a save IF the file is unchanged since it was cached, the
 *  payload matches the current schema version, and the LLM-key flavor still matches
 *  (adding/removing a key re-runs so the prose reflects the new setting); else null. */
export function loadCachedAnalysis(savePath: string, keyPresent: boolean): AnalyzeResult | null {
  try {
    const fp = fingerprint(savePath);
    if (!fp) return null;
    const path = file(savePath);
    if (!existsSync(path)) return null;
    const entry = JSON.parse(readFileSync(path, "utf8")) as CacheEntry;
    const fresh =
      entry && entry.version === CACHE_VERSION && entry.mtimeMs === fp.mtimeMs && entry.size === fp.size && entry.llmKey === keyPresent && entry.result;
    return fresh ? entry.result : null;
  } catch {
    return null;
  }
}

/** Persist the analysis for a save, fingerprinted so a later open can skip re-analysis.
 *  Best-effort: a write failure never breaks analysis — you just re-analyze next time. */
export function saveCachedAnalysis(savePath: string, result: AnalyzeResult, keyPresent: boolean): void {
  try {
    const fp = fingerprint(savePath);
    if (!fp) return;
    const dir = DIR();
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const entry: CacheEntry = { version: CACHE_VERSION, mtimeMs: fp.mtimeMs, size: fp.size, llmKey: keyPresent, result };
    writeFileSync(file(savePath), JSON.stringify(entry), "utf8");
  } catch {
    // ignore — the cache is a convenience, not load-bearing
  }
}
