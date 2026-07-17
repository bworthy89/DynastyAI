# DynastyAI

A Windows desktop companion for **EA Sports College Football 27** Dynasty mode. Point it at a dynasty save that's been exported to JSON and it reads your program, scores every position group's health, projects two years out, and writes a plain-language scouting note for each — an editorial "Program Ledger" for your roster.

It is **read-only**: it never opens, writes, or risks your actual game save. It only reads the exported JSON.

## What it shows

- **Roster health per position group** (QB, RB, WR, TE, OL, DL, LB, CB, S, ST) on a 0–100 scale, banded Elite → Critical, built from starter quality, depth, backup quality, and future eligibility.
- **Two-year projection** — how each group looks now, +1, and +2 based on who returns. (Returning players only; incoming recruits are not yet factored in.)
- **A scouting note per group** explaining the number in a coach's voice.

## Prerequisite: export your save first

DynastyAI reads a **JSON export** of your dynasty save, not the raw save file. Produce that export with the community save-parser tool, which writes a folder of per-table JSON (e.g. `…\Documents\EA SPORTS College Football 27\export\<SAVENAME>\`). Then open that folder in DynastyAI.

## Running it

```bash
npm install
npm run dev        # launches the app (Vite dev server + Electron window)
```

Then click **Open a dynasty save…** and select your exported folder.

Other scripts:

```bash
npm test           # run the engine + AI unit tests (Vitest)
npm run engine -- "<path to export folder>"   # print the analysis as a console report
npm run build:app  # build the Electron app to out/
```

## Scouting prose: local by default, richer with a key (optional)

The scouting notes are generated two ways:

- **Default (no setup, no cost):** deterministic templated prose, assembled from the engine's computed numbers. Works fully offline.
- **Optional upgrade:** set an `ANTHROPIC_API_KEY` in the environment and the notes are written by Claude instead — a richer voice, with a guardrail that rejects any sentence introducing a number the engine didn't compute.

This uses **Anthropic API credits** billed to that key (pay-per-token, from console.anthropic.com) — **not** a Claude subscription. The default model is `claude-opus-4-8`; switch `AI_MODEL` in `src/ai/config.ts` to `claude-haiku-4-5` for a much cheaper option. The app is fully functional with no key at all.

## How it's built

```
Exported save JSON
      ↓  src/parser      resolve tables by uniqueId, decode references, load records
      ↓  src/domain      normalize into clean Player / Team objects
      ↓  src/analytics   deterministic engine: group health, projection, recommendations
      ↓  src/ai          render the computed facts into scouting prose (deterministic or LLM)
      ↓  electron/main   IPC: pick a folder, run the analysis, return it
      ↓  src/renderer    React "Program Ledger" UI (the Program Almanac design)
```

The engine is pure TypeScript with no UI dependency and is unit-tested against a committed slice of a real save. Design and planning notes live in `docs/plans/`; the UI direction mockups are in `docs/design/`.
