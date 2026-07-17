# CFB 27 Dynasty Assistant — Roster Intelligence MVP Design

**Date:** 2026-07-17
**Status:** Validated design, ready for implementation planning
**Scope:** v1 (MVP) — "Full roster intelligence" for the user's team

---

## 1. What v1 is

A Windows desktop app that reads an already-exported CFB 27 dynasty save (JSON) and delivers **deep, per-position-group roster intelligence** for the user's team: how healthy each group is now, how it projects over the next two seasons, and a plain-language recommendation for each — all computed by a deterministic engine, never invented at display time.

The user's dynasty is the **Florida State Seminoles**; the reference save is preseason of the 2026 season (85-man roster).

### Decisions locked during brainstorming

| Decision | Choice | Rationale |
|---|---|---|
| Core value anchor | Full roster intelligence | It's the analytical foundation every other engine reads from; build it first, layer the rest with no rework. |
| Form factor | Electron desktop app | User preference. Mitigated by keeping all logic in a pure-TS engine testable without the shell. |
| Data input | Read the exported JSON folder (read-only) | The external parser tool already does the risky binary parsing. Reading its JSON output means v1 physically cannot corrupt a save, matching the read-only safety policy. Raw parsing is a later phase. |
| Position granularity | Position groups (~10), group-level only | Matches how rosters are actually built; less noise than ~20 fine game positions. |
| Future projection | Eligibility now, risk later | Transfer/NFL-departure chances are `-1` in preseason, so v1 projects from class year alone; risk-based discounting activates automatically when a later-stage save has that data. |

---

## 2. Architecture & data flow

```
Exported JSON folder  (read-only, produced by the external parser tool)
        │
        ▼
① Table Resolver        build uniqueId → { tableId, file } map by scanning headers
        │               (never hardcode names/tableIds; decode refs via 15-bit tableId)
        ▼
② Loader + Ref-Resolver load only the tables v1 needs; turn 32-bit ref strings into real joins
        │
        ▼
③ Domain Normalizer     raw rows → clean Player / Team objects
        │
        ▼
④ Roster Intelligence   deterministic engine: group players, score health, project depth
   Engine (pure TS)     ← the product. Standalone, unit-tested against the real FSU save.
        │
        ▼
⑤ Electron + React UI   renders what the engine computes. No logic in the UI.
```

**Load-bearing principle:** layers ①–④ are plain TypeScript with zero Electron/React dependency. They run from a Node script and are tested against the actual save before any window exists. The Electron shell (⑤) is a thin presenter. This surfaces real roster numbers on day one and answers "does the projection match reality" in a test harness, not by clicking a UI.

For v1 the engine loads only **Player, Team, SeasonInfo** — not all 2,267 tables.

### The save data format (verified)

- The parser exports each franchise table as a JSON file: `{ meta, header, fields: [colNames], records: [{_row, _isEmpty, ...cols}] }`.
- Export location: `…\OneDrive\Documents\EA SPORTS College Football 27\export\<SAVENAME>\` — 2,268 files, ~253 MB. `Player.json` alone is 144 MB — **stream/parse selectively, never load blindly into memory.**
- **Cross-table references** are 32-character binary strings encoding **[15-bit tableId][17-bit rowIndex]**. Decode: `tableId = parseInt(bits.slice(0,15), 2); row = parseInt(bits.slice(15), 2)`. An all-zero string is a null reference. Verified: every `Recruit.Player` reference resolves to a valid Player row.

### RULE: reference tables by uniqueId, never by name or tableId

Table names and tableIds change after game updates; using them can read the wrong table and corrupt saves. The stable identity is `header.uniqueId`. Because the reference pointers encode the small 15-bit **tableId** (uniqueIds are 32-bit, up to ~4.29e9, and cannot fit the ref field), the resolver must:

1. Scan every table file's header once → build `uniqueId → { tableId, file }`.
2. Find a needed table by its known **nonzero uniqueId** (e.g. Player = `1612938518`).
3. Read that file's *current* tableId.
4. Use that tableId to decode/match reference pointers.

Never hardcode a tableId. **Edge case:** `uniqueId 0` is a sentinel shared by ~17 empty/placeholder tables (`UnknownTable`, `[]` array sub-tables) — treat 0 as "not addressable by uniqueId." All real data tables have distinct nonzero uniqueIds. (Verified: 2,267 tables, 0 missing uniqueId, 0 tableId collisions.)

---

## 3. The roster health model

Every position group gets a **0–100 health score** from four sub-scores, each computed only from data reliably present in any save (OVR, class year, redshirt, dev trait — no transfer/NFL risk needed):

| Sub-score | Weight | Measures |
|---|---|---|
| **Starter quality** | 35% | OVR of the top-N players who would start the group |
| **Depth adequacy** | 30% | Head count vs. a target for that group (below starter count = severe penalty) |
| **Backup quality** | 20% | OVR of the next-man-up tier — is there a cliff behind the starters? |
| **Future outlook** | 15% | Senior-heavy groups lose points; young players with `College_Impact` / `College_Star` dev traits gain them |

**Grouping (v1):** QB, RB, WR, TE, OL, DL, LB, CB, S, ST. Edge rushers fold into DL/LB — the game labels them LE/RE/OLB, and a clean EDGE split needs scheme assumptions we won't bake in yet.

**Target counts** drive depth adequacy — e.g. QB ~3 (1 starter), OL ~9 (5 starters), WR ~7 (3 starters), CB ~6 (2–3 starters). Final defaults live in config (see below).

**Status bands:** 80+ Elite · 65–79 Good · 50–64 Adequate · 35–49 Thin · <35 Critical.

**Hard override:** if a group has fewer bodies than it needs starters, it is forced to **Critical** regardless of the computed score — you cannot field the position, and no quality score should paper over that.

**Tunability:** all weights, target counts, and OVR benchmarks live in **one config module** with documented defaults. They are educated guesses; once real FSU numbers are visible, they get tuned in one place. The engine computes; nothing is invented at display time.

### Data encodings (verified on FSU roster)

- `SchoolYear`: Freshman / Sophomore / Junior / Senior (no separate 5th-year class).
- `RedshirtStatus`: `Eligible` (redshirt still available) or `Previous` (already used). Feeds a *future* "who should I redshirt?" feature, **not** the projection.
- `TraitDevelopment`: Normal / College_Impact / College_Star.

### Projection logic

- **Next year** = current roster minus graduating seniors; everyone else advances one class.
- **+2 years** = same rule applied twice (this year's juniors and seniors are gone).
- Each projected roster is re-scored by the **same** health model, so Now / Next / +2 are computed numbers.
- **v1 does NOT add incoming recruits** to projections — that is the recruiting engine (later phase). Projections read as "returning players only, before signing anyone" and must be labeled as such in the UI.

---

## 4. The v1 screens

Two screens only.

### Screen 1 — Folder Select
Point the app at the exported JSON folder. It reads `SeasonInfo` + `Team`, confirms a user team was found ("Florida State Seminoles · 2026 · Preseason"), and remembers the last folder.

### Screen 2 — Roster Intelligence
A context strip (team, season, stage) over the group health table:

```
GROUP  HEALTH        STATUS     CNT  TOP   NOW  →  NEXT  →  +2     RECOMMENDATION
OL     ███░░ 62      Adequate    9   87    Good   Thin   Critical  Target 2 OL — 4 of 9 gone by +2
WR     ████░ 78      Good        8   92    Good   Good   Thin      Healthy near-term
CB     ██░░░ 41  ⚠   Critical   10   82    Elite  Good   Thin      Deep now, ages out fast
QB     ████░ 74      Good        5   ...
```

The **Now → Next → +2** columns re-run the health model on the projected roster (labeled "returning players only, before recruiting").

**Click a group** to expand a detail panel:
- Players in the group (name, OVR, class, redshirt, dev trait), sorted by OVR.
- **Sub-score breakdown** (starter 35 / depth 30 / backup 20 / future 15) so the health number is fully explainable.
- Class distribution — who graduates when.
- The deterministic recommendation with its reasoning.

---

## 5. Scope boundaries

**Explicitly OUT of v1** (each a clean later phase):

- Raw binary save parsing (JSON folder only)
- Recruiting War Room / recruit scoring
- Transfer & NFL-departure center (data is `-1` in preseason)
- Weekly Coach Briefing & priority engine
- AI Coach / "Ask Your Dynasty" chat — **no LLM in v1**; recommendations are rule-based
- Historical snapshots, SQLite, dynasty memory
- Program Strategy Advisor (points / NIL / facilities)
- Auto-detect & file monitoring
- Fine-position drill-down
- Incoming recruits in projection
- Analysis of teams other than the user's

**IN v1:** read-only JSON loader, uniqueId-based resolver + ref decoder, domain normalizer (Player/Team), the position-group health + eligibility-projection engine, rule-based recommendations, and the two-screen Electron shell.

---

## 6. Testing strategy

The engine is pure TS tested against the real save *before* the UI exists.

1. **Unit tests on the resolver/decoder** (written first, TDD): the 15/17-bit ref decode and `uniqueId → tableId` map, asserted against known values (every `Recruit.Player` ref resolves into the Player table; a specific recruit maps to the expected player).
2. **Golden snapshot tests:** run the full engine over the static FSU export and snapshot all 10 group scores + projections. The save doesn't change, so output is deterministic; any code change that shifts a number is caught.
3. **Invariant assertions:** health ∈ [0,100]; count < starters ⇒ Critical; groups partition the roster with no player double-counted; projected next-year = current minus graduating seniors.
4. **The `-1` degradation test:** confirm the engine runs correctly on the current save where risk data is absent — never crashes, never misleads.
5. **Manual verification checkpoint:** before trusting the golden files, eyeball OL and CB against the raw roster to confirm the model matches reality.

### Definition of done
Point the app at the export folder → see FSU's 10 group health scores, drill-downs, and Next/+2 projection, with the numbers verified against the raw roster.

---

## 7. Proposed technology (from spec, trimmed to v1 needs)

Electron · React · TypeScript · Vite · Tailwind CSS · shadcn/ui. State: Zustand. Charts: minimal (health bars) — Recharts only if needed. **Not in v1:** SQLite (no snapshots yet), any LLM SDK, madden-franchise (no raw parsing yet).

### Proposed folder shape (v1 subset)
```
src/
  main/            electron entry, IPC to invoke the engine, folder picker
  renderer/        React UI — Folder Select + Roster Intelligence screens
  parser/          table resolver, loader, reference decoder
  domain/          Player, Team, normalizers
  analytics/       roster-health.ts, future-depth.ts, recommendations.ts, config.ts
  shared/          types, constants, utils
tests/             resolver unit tests, engine golden snapshots, invariants
```
