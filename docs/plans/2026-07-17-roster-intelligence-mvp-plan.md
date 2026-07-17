# Roster Intelligence MVP — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Ship a Windows Electron app that reads an exported CFB 27 dynasty save (JSON) and shows deep, per-position-group roster intelligence for the user's team (Florida State), with health scores, two-year projection, and rule-based recommendations — all computed by a deterministic, unit-tested TypeScript engine.

**Architecture:** Pure-TypeScript layers (resolver → loader → normalizer → analytics engine) with **zero** Electron/React dependency, tested against real save data before any UI exists. A thin Electron + React shell renders what the engine computes; no logic in the UI.

**Tech Stack:** TypeScript · Node 24 · Vitest (tests) · Electron · React · Vite · Tailwind CSS · Zustand. Package manager: npm.

**Companion design doc:** `docs/plans/2026-07-17-roster-intelligence-mvp-design.md` — read it first for the full rationale.

---

## Critical domain facts (do not re-derive)

**The save export.** The external parser tool writes each franchise table as a JSON file shaped `{ meta, header, fields: string[], records: Array<{_row, _isEmpty, ...cols}> }`. The real export lives at:

```
C:\Users\bwort\OneDrive\Documents\EA SPORTS College Football 27\export\DYNASTY-JUL10-09h45m31-AUTOSAVE
```

`Player.json` is 144 MB — **never** `JSON.parse` it blindly in the UI path; the engine only ever reads the FSU-slim fixture in tests. At runtime the app reads the user-selected real folder, but v1 filters Player to one team immediately.

**RULE — address tables by `uniqueId`, never by filename or `tableId`.** Names and tableIds change on game updates and can read the wrong table (save-corruption risk in write tools). Reference pointers inside the data encode the small 15-bit `tableId`, so the resolver maps `uniqueId → { tableId, file }` and always looks tables up by their known nonzero uniqueId.

**The three v1 tables and their stable uniqueIds:**

| Logical table | uniqueId (stable) | tableId (this export) | Records |
|---|---|---|---|
| Player | `1612938518` | 4244 | 16500 cap |
| Team (the real 143-team roster table) | `3359508968` | 6334 | 143 |
| SeasonInfo | `3123991521` | 4141 | 1 |

There are ~30 files named `Team`; only uniqueId `3359508968` is the real one (143 records, has a `UserCharacter` field). `uniqueId 0` is a sentinel for empty/placeholder tables — never a real target.

**Reference-string encoding** (foundational, for the decoder utility): a 32-char binary string = `[15-bit tableId][17-bit rowIndex]`. All-zero = null. Decode: `tableId = parseInt(bits.slice(0,15),2); row = parseInt(bits.slice(15),2)`.

**User-team detection:** the team record whose `UserCharacter` field is NOT all zeros. In this save that's Florida State, `TeamIndex = 27`.

**Player→Team join:** `Player.TeamIndex === Team.TeamIndex` (integer field, not a binary ref). Filter to real players with `!_isEmpty && OverallRating > 0`.

**Verified field encodings:**
- `SchoolYear`: `"Freshman" | "Sophomore" | "Junior" | "Senior"`.
- `RedshirtStatus`: `"Eligible" | "Previous"`.
- `TraitDevelopment`: `"Normal" | "College_Impact" | "College_Star"`.
- Observed positions: QB, HB, WR, TE, LT, LG, C, RG, RT, LE, RE, DT, LOLB, ROLB, MLB, CB, SS, FS, K, P.
- Preseason `AbsoluteTransferChance` / `AbsoluteGoProChance` are `-1` (unavailable) — v1 does not use them.

---

## Phase A — Foundation

### Task A1: Project scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `src/.gitkeep`, `tests/.gitkeep`

**Step 1:** Initialize npm and install dev deps.
```bash
cd E:/DynastyAI
npm init -y
npm i -D typescript vitest @types/node tsx
```

**Step 2:** Write `tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "types": ["node"],
    "outDir": "dist",
    "rootDir": "."
  },
  "include": ["src", "tests"]
}
```

**Step 3:** Write `vitest.config.ts`:
```ts
import { defineConfig } from "vitest/config";
export default defineConfig({ test: { globals: true, environment: "node" } });
```

**Step 4:** Add scripts to `package.json`:
```json
"type": "module",
"scripts": {
  "test": "vitest run",
  "test:watch": "vitest",
  "engine": "tsx src/cli/run-engine.ts"
}
```

**Step 5:** Verify tooling works.
Run: `npx vitest run` — Expected: "No test files found" (exit 0), proving vitest is installed.

**Step 6: Commit**
```bash
git add -A && git commit -m "chore: scaffold TS + vitest project"
```

---

### Task A2: Generate committed test fixtures

Fixtures are slim, deterministic subsets of the real export — small enough to commit (~90 KB) and enough to test the whole engine.

**Files:**
- Create: `scripts/make-fixtures.mjs`
- Produces: `tests/fixtures/save-export/0045_SeasonInfo.json`, `2220_Team.json`, `0148_Player.json`

**Step 1:** Write `scripts/make-fixtures.mjs`:
```js
import fs from "node:fs";
import path from "node:path";

const SRC = "C:/Users/bwort/OneDrive/Documents/EA SPORTS College Football 27/export/DYNASTY-JUL10-09h45m31-AUTOSAVE";
const OUT = "tests/fixtures/save-export";
fs.mkdirSync(OUT, { recursive: true });

const read = (f) => JSON.parse(fs.readFileSync(path.join(SRC, f), "utf8"));
const slimHeader = (h) => ({ name: h.name, tableId: h.tableId, uniqueId: h.uniqueId });

// SeasonInfo — copy whole (tiny)
fs.copyFileSync(path.join(SRC, "0045_SeasonInfo.json"), path.join(OUT, "0045_SeasonInfo.json"));

// Team — keep FSU + 2 others (to prove uniqueId disambiguation), all fields
const T = read("2220_Team.json");
const fsu = T.records.find((r) => r.DisplayName === "Florida State");
const others = T.records.filter((r) => !r._isEmpty && r.DisplayName && r.DisplayName !== "Florida State").slice(0, 2);
fs.writeFileSync(path.join(OUT, "2220_Team.json"),
  JSON.stringify({ meta: T.meta, header: slimHeader(T.header), fields: T.fields, records: [fsu, ...others] }, null, 1));

// Player — FSU roster only, keep every field (still small for 85 rows)
const P = read("0148_Player.json");
const roster = P.records.filter((r) => !r._isEmpty && r.TeamIndex === fsu.TeamIndex && r.OverallRating > 0);
fs.writeFileSync(path.join(OUT, "0148_Player.json"),
  JSON.stringify({ meta: P.meta, header: slimHeader(P.header), fields: P.fields, records: roster }, null, 1));

console.log(`Fixtures written: ${roster.length} FSU players, ${1 + others.length} teams.`);
```

**Step 2:** Run it.
Run: `node scripts/make-fixtures.mjs`
Expected: `Fixtures written: 85 FSU players, 3 teams.`

**Step 3:** Sanity-check the fixture is small and valid.
Run: `node -e "const p=require('./tests/fixtures/save-export/0148_Player.json'); console.log(p.records.length, p.header.uniqueId)"`
Expected: `85 1612938518`

**Step 4: Commit** (fixtures ARE committed — override the `.gitignore` export rule, which only targets the runtime folder):
```bash
git add -f tests/fixtures/save-export scripts/make-fixtures.mjs
git commit -m "test: add slim FSU save fixtures generated from real export"
```
> Note: `.gitignore` ignores `export/` and `tests/fixtures/save-export/`. Use `git add -f` to force-add these deterministic committed fixtures. (Alternatively, edit `.gitignore` to un-ignore `tests/fixtures/`.)

---

## Phase B — The engine (pure TypeScript, TDD)

All Phase B code lives under `src/` with **no** Electron/React imports.

### Task B1: Reference decoder utility

**Files:**
- Create: `src/parser/decode-ref.ts`
- Test: `tests/parser/decode-ref.test.ts`

**Step 1: Write the failing test.**
```ts
import { describe, it, expect } from "vitest";
import { decodeRef } from "../../src/parser/decode-ref.js";

describe("decodeRef", () => {
  it("decodes [15-bit tableId][17-bit row]", () => {
    // Player tableId 4244; row 7817 -> confirmed real ref from the save
    expect(decodeRef("00100001001010000001111010001001")).toEqual({ tableId: 4244, row: 7817 });
  });
  it("returns null for the all-zero (null) ref", () => {
    expect(decodeRef("00000000000000000000000000000000")).toBeNull();
  });
  it("returns null for malformed input", () => {
    expect(decodeRef("not-binary")).toBeNull();
    expect(decodeRef("")).toBeNull();
  });
});
```

**Step 2: Run — expect FAIL** (`decodeRef is not a function`).
Run: `npx vitest run tests/parser/decode-ref.test.ts`

**Step 3: Implement.**
```ts
export interface TableRef { tableId: number; row: number; }

export function decodeRef(bits: string): TableRef | null {
  if (!/^[01]{32}$/.test(bits)) return null;
  if (bits === "0".repeat(32)) return null;
  return { tableId: parseInt(bits.slice(0, 15), 2), row: parseInt(bits.slice(15), 2) };
}
```

**Step 4: Run — expect PASS.**
**Step 5: Commit.** `git add -A && git commit -m "feat(parser): reference-string decoder"`

---

### Task B2: Table resolver (uniqueId → file/tableId)

Scans a save folder's headers once and lets callers find a table by its stable uniqueId.

**Files:**
- Create: `src/parser/table-resolver.ts`
- Test: `tests/parser/table-resolver.test.ts`

**Step 1: Write the failing test.**
```ts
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
});
```

**Step 2: Run — expect FAIL.**

**Step 3: Implement.** Read only each file's header slice (first ~4 KB) so we never load 144 MB.
```ts
import fs from "node:fs";
import path from "node:path";

export interface TableLocation { file: string; tableId: number; uniqueId: number; name: string; }
export interface TableIndex { byUniqueId(uniqueId: number): TableLocation; all(): TableLocation[]; }

function readHeaderSlice(file: string): string {
  const fd = fs.openSync(file, "r");
  try { const buf = Buffer.alloc(4096); const n = fs.readSync(fd, buf, 0, 4096, 0); return buf.toString("utf8", 0, n); }
  finally { fs.closeSync(fd); }
}

export function buildTableIndex(dir: string): TableIndex {
  const map = new Map<number, TableLocation>();
  const all: TableLocation[] = [];
  for (const name of fs.readdirSync(dir)) {
    if (!/^\d+_.*\.json$/.test(name)) continue;
    const file = path.join(dir, name);
    const s = readHeaderSlice(file);
    const uid = Number((s.match(/"uniqueId":\s*(\d+)/) || [])[1]);
    const tid = Number((s.match(/"tableId":\s*(\d+)/) || [])[1]);
    if (!uid) continue; // uniqueId 0 = placeholder, not addressable
    const loc: TableLocation = { file, tableId: tid, uniqueId: uid, name };
    all.push(loc);
    if (!map.has(uid)) map.set(uid, loc);
  }
  return {
    byUniqueId(uniqueId) {
      const loc = map.get(uniqueId);
      if (!loc) throw new Error(`No table with uniqueId ${uniqueId} in ${dir}`);
      return loc;
    },
    all: () => all,
  };
}
```

**Step 4: Run — expect PASS.**
**Step 5: Commit.** `git commit -am "feat(parser): uniqueId-based table resolver"`

---

### Task B3: Table loader

**Files:**
- Create: `src/parser/load-table.ts`
- Test: `tests/parser/load-table.test.ts`

**Step 1: Failing test.**
```ts
import { describe, it, expect } from "vitest";
import { buildTableIndex } from "../../src/parser/table-resolver.js";
import { loadRecords } from "../../src/parser/load-table.js";

describe("loadRecords", () => {
  const idx = buildTableIndex("tests/fixtures/save-export");
  it("loads non-empty records for a table by uniqueId", () => {
    const players = loadRecords(idx, 1612938518);
    expect(players.length).toBe(85);
    expect(players.every((r) => r._isEmpty === false)).toBe(true);
    expect(players[0]).toHaveProperty("OverallRating");
  });
});
```

**Step 2: Run — expect FAIL.**

**Step 3: Implement.**
```ts
import fs from "node:fs";
import type { TableIndex } from "./table-resolver.js";

export type Row = Record<string, unknown> & { _row: number; _isEmpty: boolean };

export function loadRecords(idx: TableIndex, uniqueId: number): Row[] {
  const loc = idx.byUniqueId(uniqueId);
  const data = JSON.parse(fs.readFileSync(loc.file, "utf8"));
  return (data.records as Row[]).filter((r) => r._isEmpty === false);
}
```

**Step 4: Run — expect PASS.** **Step 5: Commit.** `git commit -am "feat(parser): table record loader"`

---

### Task B4: Domain types + Team normalizer (user-team detection)

**Files:**
- Create: `src/domain/types.ts`, `src/domain/normalize-team.ts`
- Test: `tests/domain/normalize-team.test.ts`

**Step 1: Failing test.**
```ts
import { describe, it, expect } from "vitest";
import { buildTableIndex } from "../../src/parser/table-resolver.js";
import { loadRecords } from "../../src/parser/load-table.js";
import { findUserTeam } from "../../src/domain/normalize-team.js";

describe("findUserTeam", () => {
  const idx = buildTableIndex("tests/fixtures/save-export");
  const teams = loadRecords(idx, 3359508968);
  it("identifies the user's team by a non-zero UserCharacter", () => {
    const t = findUserTeam(teams);
    expect(t.name).toBe("Florida State");
    expect(t.teamIndex).toBe(27);
  });
});
```

**Step 2: Run — expect FAIL.**

**Step 3: Implement.**
`src/domain/types.ts`:
```ts
export interface Team { teamIndex: number; name: string; }
export interface Player {
  row: number; firstName: string; lastName: string; position: string;
  overall: number; schoolYear: "Freshman" | "Sophomore" | "Junior" | "Senior";
  redshirt: "Eligible" | "Previous"; dev: "Normal" | "College_Impact" | "College_Star";
}
```
`src/domain/normalize-team.ts`:
```ts
import type { Row } from "../parser/load-table.js";
import type { Team } from "./types.js";

const isZeroRef = (v: unknown) => typeof v === "string" && /^0*$/.test(v);

export function findUserTeam(teamRows: Row[]): Team {
  const row = teamRows.find((r) => r.UserCharacter && !isZeroRef(r.UserCharacter));
  if (!row) throw new Error("No user-controlled team found (no non-zero UserCharacter).");
  return { teamIndex: Number(row.TeamIndex), name: String(row.DisplayName ?? row.LongName) };
}
```

**Step 4: Run — expect PASS.** **Step 5: Commit.** `git commit -am "feat(domain): user-team detection"`

---

### Task B5: Player normalizer (roster for a team)

**Files:**
- Create: `src/domain/normalize-player.ts`
- Test: `tests/domain/normalize-player.test.ts`

**Step 1: Failing test.**
```ts
import { describe, it, expect } from "vitest";
import { buildTableIndex } from "../../src/parser/table-resolver.js";
import { loadRecords } from "../../src/parser/load-table.js";
import { rosterForTeam } from "../../src/domain/normalize-player.js";

describe("rosterForTeam", () => {
  const idx = buildTableIndex("tests/fixtures/save-export");
  const players = loadRecords(idx, 1612938518);
  const roster = rosterForTeam(players, 27);
  it("returns the 85-man FSU roster as clean Player objects", () => {
    expect(roster.length).toBe(85);
    const duce = roster.find((p) => p.lastName === "Robinson" && p.position === "WR");
    expect(duce?.overall).toBe(92);
    expect(duce?.schoolYear).toBe("Senior");
  });
});
```

**Step 2: Run — expect FAIL.**

**Step 3: Implement.**
```ts
import type { Row } from "../parser/load-table.js";
import type { Player } from "./types.js";

export function rosterForTeam(playerRows: Row[], teamIndex: number): Player[] {
  return playerRows
    .filter((r) => Number(r.TeamIndex) === teamIndex && Number(r.OverallRating) > 0)
    .map((r) => ({
      row: r._row,
      firstName: String(r.FirstName ?? ""),
      lastName: String(r.LastName ?? ""),
      position: String(r.Position),
      overall: Number(r.OverallRating),
      schoolYear: r.SchoolYear as Player["schoolYear"],
      redshirt: r.RedshirtStatus as Player["redshirt"],
      dev: r.TraitDevelopment as Player["dev"],
    }));
}
```

**Step 4: Run — expect PASS.** **Step 5: Commit.** `git commit -am "feat(domain): roster normalizer"`

---

### Task B6: Config + position grouping

**Files:**
- Create: `src/analytics/config.ts`, `src/analytics/position-groups.ts`
- Test: `tests/analytics/position-groups.test.ts`

**Step 1:** Write `src/analytics/config.ts` (single source of tunables):
```ts
export type GroupKey = "QB" | "RB" | "WR" | "TE" | "OL" | "DL" | "LB" | "CB" | "S" | "ST";

export const POSITION_TO_GROUP: Record<string, GroupKey> = {
  QB: "QB", HB: "RB", FB: "RB", WR: "WR", TE: "TE",
  LT: "OL", LG: "OL", C: "OL", RG: "OL", RT: "OL",
  LE: "DL", RE: "DL", DT: "DL",
  LOLB: "LB", ROLB: "LB", MLB: "LB", LB: "LB",
  CB: "CB", SS: "S", FS: "S", K: "ST", P: "ST",
};

// starters = players who see meaningful field time; target = healthy roster count
export const GROUP_TARGETS: Record<GroupKey, { starters: number; target: number }> = {
  QB: { starters: 1, target: 3 }, RB: { starters: 2, target: 4 },
  WR: { starters: 3, target: 7 }, TE: { starters: 2, target: 4 },
  OL: { starters: 5, target: 9 }, DL: { starters: 4, target: 8 },
  LB: { starters: 3, target: 7 }, CB: { starters: 2, target: 6 },
  S:  { starters: 2, target: 5 }, ST: { starters: 2, target: 3 },
};

export const WEIGHTS = { starterQuality: 0.35, depth: 0.30, backupQuality: 0.20, future: 0.15 };

export const STATUS_BANDS = [
  { min: 80, status: "Elite" }, { min: 65, status: "Good" },
  { min: 50, status: "Adequate" }, { min: 35, status: "Thin" }, { min: 0, status: "Critical" },
] as const;
export type Status = typeof STATUS_BANDS[number]["status"];

/** OVR -> 0..100 quality. 50->0, 90->100, clamped. */
export const qualityFromOvr = (ovr: number) => Math.max(0, Math.min(100, (ovr - 50) * 2.5));
```

**Step 2: Failing test** for grouping:
```ts
import { describe, it, expect } from "vitest";
import { groupRoster } from "../../src/analytics/position-groups.js";
import type { Player } from "../../src/domain/types.js";

const mk = (position: string, overall: number): Player =>
  ({ row: 0, firstName: "x", lastName: "y", position, overall, schoolYear: "Junior", redshirt: "Eligible", dev: "Normal" });

describe("groupRoster", () => {
  it("maps fine positions into groups and partitions with no double-count", () => {
    const roster = [mk("LT", 80), mk("C", 70), mk("HB", 88), mk("MLB", 75)];
    const groups = groupRoster(roster);
    expect(groups.OL.map((p) => p.position).sort()).toEqual(["C", "LT"]);
    expect(groups.RB.length).toBe(1);
    expect(Object.values(groups).flat().length).toBe(roster.length);
  });
});
```

**Step 3: Run — expect FAIL.**

**Step 4: Implement** `src/analytics/position-groups.ts`:
```ts
import type { Player } from "../domain/types.js";
import { POSITION_TO_GROUP, type GroupKey } from "./config.js";

export type GroupedRoster = Record<GroupKey, Player[]>;

export function groupRoster(roster: Player[]): GroupedRoster {
  const groups = { QB: [], RB: [], WR: [], TE: [], OL: [], DL: [], LB: [], CB: [], S: [], ST: [] } as GroupedRoster;
  for (const p of roster) {
    const g = POSITION_TO_GROUP[p.position];
    if (!g) throw new Error(`Unmapped position: ${p.position}`);
    groups[g].push(p);
  }
  return groups;
}
```

**Step 5: Run — expect PASS.** **Step 6: Commit.** `git commit -am "feat(analytics): config + position grouping"`

---

### Task B7: Health sub-scores

**Files:**
- Create: `src/analytics/subscores.ts`
- Test: `tests/analytics/subscores.test.ts`

**Step 1: Failing test.**
```ts
import { describe, it, expect } from "vitest";
import { starterQuality, depthAdequacy, backupQuality, futureOutlook } from "../../src/analytics/subscores.js";
import type { Player } from "../../src/domain/types.js";

const mk = (overall: number, schoolYear: Player["schoolYear"] = "Junior", dev: Player["dev"] = "Normal"): Player =>
  ({ row: 0, firstName: "x", lastName: "y", position: "WR", overall, schoolYear, redshirt: "Eligible", dev });

describe("subscores", () => {
  it("starterQuality averages quality of the top `starters` by OVR", () => {
    // top 3 = 90,80,70 -> quality 100,75,50 -> avg 75
    const s = starterQuality([mk(60), mk(90), mk(70), mk(80)], 3);
    expect(Math.round(s)).toBe(75);
  });
  it("depthAdequacy is count/target*100, but heavily penalized below starter count", () => {
    expect(depthAdequacy(9, { starters: 5, target: 9 })).toBe(100);
    expect(depthAdequacy(3, { starters: 5, target: 9 })).toBeLessThan(40); // below starters
  });
  it("backupQuality scores the tier behind the starters", () => {
    // starters=1 -> backups are ranks 2..target; here just the 70 -> quality 50
    expect(Math.round(backupQuality([mk(90), mk(70)], 1, 3))).toBe(50);
    expect(backupQuality([mk(90)], 1, 3)).toBe(0); // no backups at all
  });
  it("futureOutlook penalizes senior-heavy groups and rewards young dev talent", () => {
    const allSeniors = [mk(80, "Senior"), mk(80, "Senior")];
    const youngStuds = [mk(80, "Freshman", "College_Star"), mk(80, "Sophomore", "College_Impact")];
    expect(futureOutlook(youngStuds)).toBeGreaterThan(futureOutlook(allSeniors));
  });
});
```

**Step 2: Run — expect FAIL.**

**Step 3: Implement** `src/analytics/subscores.ts`:
```ts
import type { Player } from "../domain/types.js";
import { qualityFromOvr } from "./config.js";

const byOvrDesc = (a: Player, b: Player) => b.overall - a.overall;
const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

export function starterQuality(group: Player[], starters: number): number {
  const top = [...group].sort(byOvrDesc).slice(0, starters);
  return avg(top.map((p) => qualityFromOvr(p.overall)));
}

export function depthAdequacy(count: number, t: { starters: number; target: number }): number {
  if (count < t.starters) return (count / t.starters) * 40; // can't even field it
  return Math.min(100, (count / t.target) * 100);
}

export function backupQuality(group: Player[], starters: number, target: number): number {
  const backups = [...group].sort(byOvrDesc).slice(starters, target);
  return avg(backups.map((p) => qualityFromOvr(p.overall)));
}

export function futureOutlook(group: Player[]): number {
  if (group.length === 0) return 0;
  const seniorShare = group.filter((p) => p.schoolYear === "Senior").length / group.length;
  const devBonus = Math.min(20, group.filter(
    (p) => p.schoolYear !== "Senior" && (p.dev === "College_Impact" || p.dev === "College_Star")
  ).length * 5);
  return Math.max(0, Math.min(100, 100 - seniorShare * 60 + devBonus));
}
```

**Step 4: Run — expect PASS.** **Step 5: Commit.** `git commit -am "feat(analytics): roster health sub-scores"`

---

### Task B8: Composite health score + status + hard override

**Files:**
- Create: `src/analytics/health.ts`
- Test: `tests/analytics/health.test.ts`

**Step 1: Failing test.**
```ts
import { describe, it, expect } from "vitest";
import { groupHealth } from "../../src/analytics/health.js";
import type { Player } from "../../src/domain/types.js";

const mk = (overall: number, sy: Player["schoolYear"] = "Junior"): Player =>
  ({ row: 0, firstName: "x", lastName: "y", position: "CB", overall, schoolYear: sy, redshirt: "Eligible", dev: "Normal" });

describe("groupHealth", () => {
  it("returns a 0-100 score, sub-scores, and a status band", () => {
    const h = groupHealth("CB", [mk(85), mk(80), mk(78), mk(72), mk(70), mk(68)]);
    expect(h.score).toBeGreaterThanOrEqual(0);
    expect(h.score).toBeLessThanOrEqual(100);
    expect(h.subscores).toHaveProperty("starterQuality");
    expect(["Elite", "Good", "Adequate", "Thin", "Critical"]).toContain(h.status);
  });
  it("forces Critical when count is below the starter requirement, regardless of quality", () => {
    const h = groupHealth("OL", [mk(99), mk(99)]); // 2 elite linemen, needs 5 starters
    expect(h.status).toBe("Critical");
  });
});
```

**Step 2: Run — expect FAIL.**

**Step 3: Implement** `src/analytics/health.ts`:
```ts
import type { Player } from "../domain/types.js";
import { GROUP_TARGETS, WEIGHTS, STATUS_BANDS, type GroupKey, type Status } from "./config.js";
import { starterQuality, depthAdequacy, backupQuality, futureOutlook } from "./subscores.js";

export interface GroupHealth {
  group: GroupKey; count: number; topOverall: number; score: number; status: Status;
  subscores: { starterQuality: number; depth: number; backupQuality: number; future: number };
  belowStarterMinimum: boolean;
}

function bandFor(score: number): Status {
  return STATUS_BANDS.find((b) => score >= b.min)!.status;
}

export function groupHealth(group: GroupKey, players: Player[]): GroupHealth {
  const t = GROUP_TARGETS[group];
  const sub = {
    starterQuality: starterQuality(players, t.starters),
    depth: depthAdequacy(players.length, t),
    backupQuality: backupQuality(players, t.starters, t.target),
    future: futureOutlook(players),
  };
  const score = Math.round(
    sub.starterQuality * WEIGHTS.starterQuality + sub.depth * WEIGHTS.depth +
    sub.backupQuality * WEIGHTS.backupQuality + sub.future * WEIGHTS.future,
  );
  const belowStarterMinimum = players.length < t.starters;
  return {
    group, count: players.length,
    topOverall: players.reduce((m, p) => Math.max(m, p.overall), 0),
    score, status: belowStarterMinimum ? "Critical" : bandFor(score),
    subscores: sub, belowStarterMinimum,
  };
}
```

**Step 4: Run — expect PASS.** **Step 5: Commit.** `git commit -am "feat(analytics): composite group health + hard override"`

---

### Task B9: Eligibility projection

**Files:**
- Create: `src/analytics/projection.ts`
- Test: `tests/analytics/projection.test.ts`

**Step 1: Failing test.**
```ts
import { describe, it, expect } from "vitest";
import { advanceYear } from "../../src/analytics/projection.js";
import type { Player } from "../../src/domain/types.js";

const mk = (sy: Player["schoolYear"]): Player =>
  ({ row: 0, firstName: "x", lastName: "y", position: "WR", overall: 80, schoolYear: sy, redshirt: "Eligible", dev: "Normal" });

describe("advanceYear", () => {
  it("graduates seniors and advances everyone else one class", () => {
    const next = advanceYear([mk("Senior"), mk("Junior"), mk("Sophomore"), mk("Freshman")]);
    expect(next.map((p) => p.schoolYear).sort()).toEqual(["Junior", "Senior", "Sophomore"]);
  });
});
```

**Step 2: Run — expect FAIL.**

**Step 3: Implement** `src/analytics/projection.ts`:
```ts
import type { Player } from "../domain/types.js";

const NEXT: Record<Player["schoolYear"], Player["schoolYear"] | null> = {
  Freshman: "Sophomore", Sophomore: "Junior", Junior: "Senior", Senior: null,
};

/** Returning roster one year later: seniors graduate, everyone else advances.
 *  Does NOT add incoming recruits (v1 scope). */
export function advanceYear(roster: Player[]): Player[] {
  return roster.flatMap((p) => {
    const sy = NEXT[p.schoolYear];
    return sy ? [{ ...p, schoolYear: sy }] : [];
  });
}
```

**Step 4: Run — expect PASS.** **Step 5: Commit.** `git commit -am "feat(analytics): eligibility-based year projection"`

---

### Task B10: Rule-based recommendations

**Files:**
- Create: `src/analytics/recommend.ts`
- Test: `tests/analytics/recommend.test.ts`

**Step 1: Failing test.**
```ts
import { describe, it, expect } from "vitest";
import { recommendForGroup } from "../../src/analytics/recommend.js";

describe("recommendForGroup", () => {
  it("recommends signing when future status is worse than current", () => {
    const rec = recommendForGroup("OL", { now: "Adequate", next: "Thin", plusTwo: "Critical" }, { graduating: 4, count: 9, bestReturner: 76 });
    expect(rec).toMatch(/OL/);
    expect(rec).toMatch(/2|two/i); // suggests a count to sign
  });
  it("says healthy when all three windows are Good or better", () => {
    const rec = recommendForGroup("WR", { now: "Good", next: "Good", plusTwo: "Good" }, { graduating: 1, count: 8, bestReturner: 88 });
    expect(rec).toMatch(/healthy|no action|stable/i);
  });
});
```

**Step 2: Run — expect FAIL.**

**Step 3: Implement** `src/analytics/recommend.ts`:
```ts
import type { GroupKey, Status } from "./config.js";

const RANK: Record<Status, number> = { Critical: 0, Thin: 1, Adequate: 2, Good: 3, Elite: 4 };
interface Windows { now: Status; next: Status; plusTwo: Status; }
interface Facts { graduating: number; count: number; bestReturner: number; }

export function recommendForGroup(group: GroupKey, w: Windows, f: Facts): string {
  const worst = Math.min(RANK[w.now], RANK[w.next], RANK[w.plusTwo]);
  if (worst >= RANK.Good) return `${group} is healthy — no action needed near-term.`;
  const need = worst <= RANK.Critical ? 3 : worst <= RANK.Thin ? 2 : 1;
  const numWord = ["", "one", "two", "three"][need];
  return `Target ${numWord} ${group} — ${f.graduating} of ${f.count} depart within two years ` +
    `(best projected returner ${f.bestReturner}).`;
}
```

**Step 4: Run — expect PASS.** **Step 5: Commit.** `git commit -am "feat(analytics): rule-based recommendations"`

---

### Task B11: Engine entrypoint + golden snapshot

Ties the layers together into one `analyzeRoster(folder)` call and locks the FSU output with a snapshot.

**Files:**
- Create: `src/analytics/engine.ts`
- Test: `tests/analytics/engine.golden.test.ts`

**Step 1: Implement** `src/analytics/engine.ts`:
```ts
import { buildTableIndex } from "../parser/table-resolver.js";
import { loadRecords } from "../parser/load-table.js";
import { findUserTeam } from "../domain/normalize-team.js";
import { rosterForTeam } from "../domain/normalize-player.js";
import { groupRoster } from "./position-groups.js";
import { groupHealth } from "./health.js";
import { advanceYear } from "./projection.js";
import { recommendForGroup } from "./recommend.js";
import type { GroupKey } from "./config.js";

const PLAYER_UID = 1612938518, TEAM_UID = 3359508968, SEASON_UID = 3123991521;
const GROUP_ORDER: GroupKey[] = ["QB", "RB", "WR", "TE", "OL", "DL", "LB", "CB", "S", "ST"];

export function analyzeRoster(folder: string) {
  const idx = buildTableIndex(folder);
  const season = loadRecords(idx, SEASON_UID)[0];
  const team = findUserTeam(loadRecords(idx, TEAM_UID));
  const roster = rosterForTeam(loadRecords(idx, PLAYER_UID), team.teamIndex);

  const now = groupRoster(roster);
  const next = groupRoster(advanceYear(roster));
  const plusTwo = groupRoster(advanceYear(advanceYear(roster)));

  const groups = GROUP_ORDER.map((g) => {
    const h = groupHealth(g, now[g]);
    const windows = { now: h.status, next: groupHealth(g, next[g]).status, plusTwo: groupHealth(g, plusTwo[g]).status };
    const graduating = now[g].length - plusTwo[g].length;
    const bestReturner = plusTwo[g].reduce((m, p) => Math.max(m, p.overall), 0);
    return { ...h, windows, players: now[g],
      recommendation: recommendForGroup(g, windows, { graduating, count: now[g].length, bestReturner }) };
  });

  return {
    team: team.name,
    season: Number(season.CurrentSeasonYear),
    stage: String(season.CurrentStage),
    rosterSize: roster.length,
    groups,
  };
}
```

**Step 2: Write the golden test.**
```ts
import { describe, it, expect } from "vitest";
import { analyzeRoster } from "../../src/analytics/engine.js";

describe("analyzeRoster (golden, FSU fixture)", () => {
  const result = analyzeRoster("tests/fixtures/save-export");

  it("reports the right team + season context", () => {
    expect(result.team).toBe("Florida State");
    expect(result.season).toBe(2026);
    expect(result.rosterSize).toBe(85);
  });
  it("covers all 10 groups exactly once", () => {
    expect(result.groups.map((g) => g.group)).toEqual(["QB","RB","WR","TE","OL","DL","LB","CB","S","ST"]);
  });
  it("matches the locked snapshot (scores, statuses, recommendations)", () => {
    const summary = result.groups.map((g) => ({
      group: g.group, count: g.count, score: g.score, status: g.status,
      windows: g.windows, recommendation: g.recommendation,
    }));
    expect(summary).toMatchSnapshot();
  });
});
```

**Step 3: Run — generates the snapshot.**
Run: `npx vitest run tests/analytics/engine.golden.test.ts`
Expected: PASS, and a new `tests/analytics/__snapshots__/engine.golden.test.ts.snap` is written.

**Step 4: MANUAL VERIFICATION CHECKPOINT (do not skip).** Open the snapshot and sanity-check against known reality:
- CB `count` should be 10, S count 8, OL count 8, WR count 8 (from the real roster breakdown).
- Any group with `belowStarterMinimum` must show `status: "Critical"`.
- Top-heavy senior groups should show a worse `plusTwo` window than `now`.
If a number looks wrong, STOP and fix the model before trusting the snapshot. Use superpowers:verification-before-completion.

**Step 5: Commit.** `git add -A && git commit -m "feat(analytics): engine entrypoint + golden FSU snapshot"`

---

### Task B12: CLI runner (day-one value)

**Files:**
- Create: `src/cli/run-engine.ts`

**Step 1: Implement** a readable console report.
```ts
import { analyzeRoster } from "../analytics/engine.js";

const folder = process.argv[2] ?? "tests/fixtures/save-export";
const r = analyzeRoster(folder);
console.log(`\n${r.team} · ${r.season} · ${r.stage} · ${r.rosterSize} players\n`);
console.log("GROUP  SCORE  STATUS      CNT  TOP   NOW→NEXT→+2            RECOMMENDATION");
for (const g of r.groups) {
  const w = `${g.windows.now}/${g.windows.next}/${g.windows.plusTwo}`;
  console.log(
    `${g.group.padEnd(5)} ${String(g.score).padStart(4)}   ${g.status.padEnd(9)} ` +
    `${String(g.count).padStart(3)}  ${String(g.topOverall).padStart(3)}   ${w.padEnd(22)} ${g.recommendation}`,
  );
}
```

**Step 2: Run against the real export** (proves the whole pipeline end-to-end on live data, not just the fixture):
```bash
npm run engine -- "C:/Users/bwort/OneDrive/Documents/EA SPORTS College Football 27/export/DYNASTY-JUL10-09h45m31-AUTOSAVE"
```
Expected: a readable FSU table with 10 group rows. Eyeball it against the design doc's example layout.

**Step 3: Commit.** `git commit -am "feat(cli): roster intelligence console report"`

> **Milestone:** The entire deterministic product now works and is verified against your real save — before a single line of UI. Everything after this is presentation.

---

## Phase C — Electron + React shell (presenter only)

> The engine is done and tested. Phase C only *renders* `analyzeRoster`'s output. Keep all logic out of the UI. UI tasks are lighter on TDD (presentation), but each ends with a manual visual check + commit.

### Task C1: Electron + Vite + React scaffold

**Files:** `electron/main.ts`, `electron/preload.ts`, `index.html`, `src/renderer/main.tsx`, `src/renderer/App.tsx`, `vite.config.ts`, updated `package.json`.

**Steps:**
1. Install: `npm i react react-dom zustand && npm i -D electron vite @vitejs/plugin-react electron-builder concurrently @types/react @types/react-dom`
2. Create a standard Electron-main + Vite-renderer setup (main creates a `BrowserWindow`, loads the Vite dev server URL in dev / the built `index.html` in prod).
3. `preload.ts` exposes a typed `window.api` bridge (contextIsolation on, nodeIntegration off).
4. Add scripts: `"dev": "concurrently \"vite\" \"electron .\""`, `"build": "vite build && electron-builder"`.
5. Verify: `npm run dev` opens a window rendering a placeholder `<App/>`.
6. Commit: `git commit -am "chore: electron + vite + react shell"`

### Task C2: Tailwind + IPC wiring

**Files:** `tailwind.config.js`, `postcss.config.js`, `src/renderer/index.css`, `electron/main.ts` (add IPC handler), `electron/preload.ts`.

**Steps:**
1. Install + init Tailwind: `npm i -D tailwindcss postcss autoprefixer && npx tailwindcss init -p`; configure `content` to `./index.html` and `./src/renderer/**/*.{ts,tsx}`; add the `@tailwind` directives to `index.css`.
2. Main process: `ipcMain.handle("pickFolder", …)` (uses `dialog.showOpenDialog`, `properties: ["openDirectory"]`) and `ipcMain.handle("analyze", (_e, folder) => analyzeRoster(folder))` — import the engine directly into main (it's pure Node).
3. Preload: expose `window.api.pickFolder()` and `window.api.analyze(folder)`.
4. Verify: from the renderer devtools, `await window.api.analyze("<real export path>")` returns the analysis object.
5. Commit: `git commit -am "feat(ui): tailwind + engine IPC bridge"`

### Task C3: Folder Select screen

**Files:** `src/renderer/screens/FolderSelect.tsx`, `src/renderer/store.ts` (Zustand: `folder`, `analysis`, `status`).

**Behavior:** A button → `window.api.pickFolder()` → `window.api.analyze(folder)`; on success store the analysis and route to the Roster screen; show the detected team/season/stage as confirmation; persist last folder to `localStorage`; show a clear error if no user team is found.

**Verify:** pick the real export folder → see "Florida State · 2026 · PreSeason · 85 players" → auto-advance.
**Commit:** `git commit -am "feat(ui): folder select screen"`

### Task C4: Roster Intelligence table

**Files:** `src/renderer/screens/RosterIntelligence.tsx`, `src/renderer/components/HealthBar.tsx`, `src/renderer/components/StatusBadge.tsx`.

**Behavior:** Context strip (team · season · stage) over a table with one row per group: Group, HealthBar(score), StatusBadge, Count, Top OVR, and the **Now → Next → +2** status trio (each a small colored badge), plus the recommendation text. Color map: Elite/Good green shades, Adequate neutral, Thin amber, Critical red. Label the Next/+2 columns with a tooltip/footnote: "returning players only — before recruiting."

**Verify:** table matches the CLI output for the same folder; Critical rows are visibly flagged.
**Commit:** `git commit -am "feat(ui): roster intelligence table"`

### Task C5: Group detail panel

**Files:** `src/renderer/components/GroupDetail.tsx`.

**Behavior:** Clicking a row expands a panel showing: the sub-score breakdown (starter 35 / depth 30 / backup 20 / future 15 as labeled bars), the player list (name, OVR, class, redshirt, dev trait) sorted by OVR, the class distribution (who graduates when), and the full recommendation with reasoning.

**Verify:** open OL and CB; confirm the sub-scores displayed equal `groups[i].subscores` and the players match the roster.
**Commit:** `git commit -am "feat(ui): group detail panel"`

### Task C6: Final polish + full verification

**Steps:**
1. Run the full suite: `npm run test` — all green.
2. `npm run dev`, walk the whole flow on the real save, confirm against Definition of Done.
3. Add a short `README.md`: what it is, how to run (`npm run dev`), the "export your save with the parser tool first" prerequisite, and the read-only guarantee.
4. Use superpowers:verification-before-completion before declaring done.
5. Commit: `git commit -am "docs: readme + v1 polish"`

---

## Definition of Done

Point the app at the export folder → see Florida State's 10 group health scores, drill-downs, and Now/Next/+2 projection, with the numbers verified against the raw roster. All engine tests (unit + golden + invariants) green. Save is never written.

## Notes for the executor
- **DRY/YAGNI/TDD.** Write the test first for every Phase B task; watch it fail; implement minimally; watch it pass; commit.
- Never load `Player.json` (144 MB) except through the team-filtered path. Tests use the FSU fixture.
- All tunables (weights, targets, OVR curve, bands) live in `src/analytics/config.ts` — change them there, re-run the golden test, review the diff.
- If the golden snapshot changes, that is a signal to *review*, not to blindly `--update`.
