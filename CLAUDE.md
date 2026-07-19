# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

DynastyAI is a **Windows Electron desktop app** that reads an EA Sports **College Football 27** dynasty save, scores every position group's health, projects two years out, and writes plain-language "scouting prose" per group — an editorial "Program Almanac" for your roster. It is **strictly read-only**: it never writes or risks the game save. It reads either a folder of exported per-table JSON *or* a raw `.sav` file (opened read-only via `madden-franchise`).

## Commands

```bash
npm install
npm run dev          # electron-vite dev: Vite renderer + Electron window (hot reload)
npm test             # vitest run — the full engine + AI + parser suite
npm run test:watch   # vitest watch mode
npm run build:app    # electron-vite build → out/
npm run engine -- "<export-folder>"   # print the roster analysis as a console table (defaults to the FSU fixture)
```

Run a single test file or by name (vitest passthrough):

```bash
npx vitest run tests/analytics/blueprint.test.ts
npx vitest run -t "largest-remainder"          # by test-name substring
```

**Dev schema probes** (`src/cli/inspect-*.ts`) are throwaway utilities that open a **raw save file** to dump the real field/enum names the parsers assume. Run with `tsx`, passing a `.sav` path (not an export folder):

```bash
npx tsx src/cli/inspect-recruits.ts "C:\...\EA SPORTS College Football 27\saves\<SAVE>"
```

Fonts are bundled locally (CSP forbids runtime font loading). Regenerate `src/renderer/styles/fonts.css` + woff2 with `node scripts/download-fonts.mjs`; `scripts/embed-fonts.mjs` is only for the standalone `docs/design/*.html` mockups, not the app.

## Architecture: a one-way pipeline

Data flows in one direction. Each layer depends only on the one above it and is unaware of the ones below.

```
raw .sav / exported JSON
  → src/parser     RecordProvider: resolve tables by uniqueId, decode 32-bit refs, hand back Row[]
  → src/domain     pure normalizers: Row[] → typed Player / Team / ProgramResources
  → src/analytics  deterministic engine: health, projection, blueprint, recruiting, GM plan, coach, …
  → src/ai         render engine facts into prose (deterministic templates, or LLM behind a guardrail)
  → electron/      IPC + composition root: pick folder, run engine + advisors, persist journals, return AnalyzeResult
  → src/renderer   React "Program Almanac" UI (hand-rolled navigation, design-token CSS)
```

**The real composition root is `electron/main.ts` (`analyzeWith`, ~main.ts:61), not `engine.ts`.** `src/analytics/engine.ts` computes only the *roster-health core* (`RosterAnalysis`). `analyzeWith` is what chains the full result: `analyzeFromProvider` → `analyzeRecruiting` → `suggestBoardNil` → `buildGmPlan` → `recordWeek` → `buildBriefing` → `analyzeCoach` / `analyzeSchedule` / `analyzeNation` / `buildTeamSummary`, then layers in LLM prose and flattens everything into the single `AnalyzeResult` wire type. **Ordering matters** — NIL enrichment mutates the board before the GM plan and recruiting advisor read it, so they agree on the same numbers.

### src/parser — the `RecordProvider` seam
Everything downstream runs off the `RecordProvider` interface (`records(uniqueId)`, `refRecord(ref)`) and is blind to the data source. Two implementations must stay behavior-identical: `jsonFolderProvider` (export folder) and `franchiseSaveProvider` (raw save, async, preloads a fixed uniqueId allowlist so it can then serve *synchronously*). `table-resolver.ts` indexes tables by reading only a 4KB header slice of each file.

### src/analytics — the deterministic engine
Pure functions of a provider + already-derived objects. **No randomness, clock, I/O, or `console` anywhere** — that is a hard invariant (the golden snapshot test depends on byte-stable output). Optional subsystems (recruiting, coach, nation, schedule, snapshot) `try/catch` and return a documented `EMPTY`/`ABSENT` constant rather than throwing. Domain concepts encoded here: **Dynasty Points / Blueprint** (4-line budget split with largest-remainder rounding), **Recruiting War Room** (prospects ranked by talent × need × commit-prob × dev, using rival `TeamInfluence`), **Coach Points** (separate currency for the head-coach talent tree), the **GM season plan**, and **NIL / transfer-portal** planning.

### src/ai — prose behind a guardrail
Turns engine facts into sentences. Selection is key-driven at the composition root: if `resolveApiKey()` returns a key, an `LlmClient` is built and passed to the advisors; otherwise everything runs deterministic templates. **The engine owns every number; the LLM may only re-voice numbers the engine computed** — `guardrail.ts` extracts quantities (digits *and* spelled-out words) from generated prose and rejects any not in the engine's allowlist, falling back to the deterministic sentence. Advisors (`blueprint-advisor`, `coach-advisor`, `recruiting-advisor`, `gm-advisor`, `coach-briefing`) all follow this same "voice-then-validate-or-fall-back" shape.

### electron/ — IPC, secrets, persistence, LAN
- **IPC** is request/response only via `ipcMain.handle`; `preload.ts` exposes exactly the matching methods as `window.api` (`contextIsolation`+`sandbox` on). `api-types.ts` is the single self-contained wire contract shared by preload and the renderer's `window.d.ts`, so the two sides can't drift.
- **API key** is stored encrypted at rest via Electron `safeStorage` (DPAPI) at `userData/openai-key.enc`, main-process only, never returned to the renderer.
- **Journals** the app keeps for itself (never the game save), keyed by team-name slug: `userData/snapshots/<slug>.json` (week-over-week history for the Briefing) and `userData/recruit-memory/<slug>.json` (cumulative recruiting hours/influence).
- **`lan-server.ts`** is a tiny HTTP companion on `0.0.0.0:5175`, separate from Vite. A phone loads the UI (Vite port), detects the missing `window.api`, and fetches `/api/analyze` with a per-launch access code (constant-time checked, LAN-origin CORS only, brute-force throttled). It serves the *last save the desktop analyzed* (`currentSavePath`).

### src/renderer — React, no router
Navigation is a **hand-rolled two-level state machine**, no router library. `App.tsx` splits on `isBrowserMode()` (phone/LAN vs Electron); inside a loaded save, `AnalyzedView.tsx` switches seven tabs by `useState` (**The Hub / Briefing / Ledger / GM / Blueprint / War Room / Nation**). The renderer never imports Electron — only `window.api`, typed from preload. `ErrorBoundary` wraps the tree at two levels (outer + per-save, keyed to reset on a new save) because one bad data edge in a save shouldn't white-screen the app. Styling is a **CSS-custom-property design-token system** (`tokens.css` → `fonts.css` → `base.css` → `screens.css`, imported in that order) — nothing hard-codes a hex; the palette lives entirely in `tokens.css`.

## Conventions that will bite you if you miss them

- **Address franchise tables by `uniqueId`, never by name or `tableId`.** uniqueId is the only stable identifier across saves/patches. `tableId` is used *only* internally to resolve references (it's what refs physically encode). Register new tables in `PRELOAD_UNIQUE_IDS` (`franchise-source.ts`).
- **References are 32-bit binary strings, split 15/17 (tableId/row); all-zeros = null.** Always resolve via `provider.refRecord(...)`; never hand-parse.
- **Provider parity is a hard contract.** Add behavior to one `RecordProvider` implementation and you must mirror it in the other (e.g. absent table → `[]`, not throw).
- **This is the Madden engine in a college costume.** Raw field/enum names carry NFL lineage (`NFLSeason`, `NflseasonWeekCount`). `src/domain/normalize-season.ts` exists to translate these; expect similar surprises elsewhere.
- **Defend against dirty data at the leaves, not the callers.** Per-field decode errors are silently tolerated; empty players are `OverallRating === 0` and filtered; enum strings are cast, not validated. Use the `num()`/`str()`/`bool()` coercers. Bad data should degrade, never throw.
- **Determinism is load-bearing.** Never introduce `Math.random`/`Date.now`/I/O into `src/analytics`. `tests/analytics/engine.golden.test.ts` locks a snapshot against a checked-in **Florida State** fixture (`tests/fixtures/save-export/`) — any scoring or tuning drift breaks it intentionally.
- **`*-config.ts` = tuning data, `*.ts` = logic.** blueprint/recruiting/gm-plan (and coach's `coach-catalog.ts`) keep all weights/thresholds/economy constants in the config file so every user-facing number traces to one named, documented knob. Many are labeled heuristics to tune once real EA outcomes are observed; some (e.g. in `gm-config.ts`) are "planned, not yet wired."
- **The LLM never introduces facts.** When touching prose, keep numbers flowing engine → facts → guardrail allowlist. New computed values a note should mention must be added to the facts/allowlist, or the guardrail will strip the sentence.
- **The sandboxed preload must stay CommonJS.** `main.ts` runs the renderer with `sandbox: true`, and Electron only loads **ESM** preloads when sandbox is *off*. Because `package.json` is `"type": "module"`, `electron.vite.config.ts` forces the preload to build as `out/preload/index.cjs` and `main.ts` loads `../preload/index.cjs`. Break that pairing (revert to a `.mjs` preload, drop the `format: "cjs"` override, or flip `sandbox`) and the preload fails to load **with no terminal error** — `window.api` goes `undefined` and `isBrowserMode()` sends the app straight to the LAN/phone connect screen instead of the desktop cover.

## Note: the README is partially stale

`README.md` still says scouting notes are written by **Claude** and to set `ANTHROPIC_API_KEY`. The AI layer was rewritten to **OpenAI** (`src/ai/openai.ts` is the only `LlmClient` impl; env var is `OPENAI_API_KEY`; default model `AI_MODEL = "gpt-5.6-sol"` in `src/ai/config.ts`; the old `src/ai/claude.ts` is deleted). Trust the code, not that section.

## Reference material

- `docs/plans/` — dated design + implementation notes for each feature (roster-intelligence MVP, blueprint advisor, weekly coach briefing, GM dashboard / NIL / transfers).
- `docs/design/*.html` — the "Program Almanac" UI mockups the renderer CSS is ported from.
- `CFB27_AI_Dynasty_Assistant_Overview.md` — the aspirational product vision (broader than what's built).
- `newsapp/` is unrelated stray content (a single Swift file) — not part of this project; ignore it.
