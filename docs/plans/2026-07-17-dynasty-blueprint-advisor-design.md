# Dynasty Blueprint Advisor — Design

**Date:** 2026-07-17
**Status:** Validated design, ready to implement
**Feature:** Advise how to allocate Dynasty Points across the program, grounded in the real save.

---

## The mechanic (confirmed: EA sources + in-game UI + save data)

CFB 27's **Dynasty Blueprint** gives you an annual **Dynasty Points** budget (use-it-or-lose-it, no rollover; refreshed each offseason). The budget is *earned* from your four **My School grades** (Conference Prestige, Brand Exposure, Stadium Atmosphere, Program Tradition) plus bonuses (AD expectations, playoff/bowl wins). You **spend** it across **4 allocation lines** (3 pillars; NIL splits into two shared pools):

| Line | What it does | Save field (Team table) |
|---|---|---|
| **Staff** | recruiting hours, player progression, −NIL demands, +more DP | `StaffProgramPointsSpent` |
| **Facilities** | raises the development ceiling / player XP | `FacilitiesProgramPointsSpent` |
| **Recruits NIL** | wins recruiting battles (offered to prospects) | `RecruitProgramPointsSpent` |
| **Roster NIL** | retains current players (transfer resistance) | `NILProgramPointsSpent` |

Verified in the save: FSU's four grade-pillar income fields sum to the exact budget (2,200 + 2,300 + 1,625 + 1,150 = **7,275** = `ProgramPointBudget`); `RemainingProgramPoints` = 4,095 is the pool to allocate; `RolloverProgramPoints` = 0 confirms no rollover. All program data lives on the **user team's Team record** — which the engine already loads (Team table, uniqueId 3359508968) — so no new table parsing is required for v1.

**Grounding caveat:** EA has NOT published exact point costs, tier prices, or diminishing-returns math. The advisor's percentages are therefore **heuristic and tunable**, presented with transparent reasoning — never as canonical game numbers.

---

## What it produces (decision: "split + reasoning")

A **suggested % split** across the 4 lines — roster-aware, so it beats the game's generic strategy-preset "Suggested %" — each with a one-line reason, plus a **"biggest marginal gain"** callout. Example:

```
THE PROGRAM BLUEPRINT · 4,095 of 7,275 pts to allocate
Facilities  40%  young roster, dense development traits
Roster NIL  35%  valuable non-seniors at retention risk
Staff       15%  coordinators already provide strong bonuses
Recruits    10%  thin recruiting board this cycle
▶ Biggest marginal gain: Facilities
```

---

## The value model

Each line gets a **0–100 value score** from signals the engine already computes (or reads off the Team record), then the scores normalize into the % split. All weights/thresholds live in `src/analytics/blueprint-config.ts` (tunable).

- **Facilities** → density of underclassmen with `College_Impact`/`College_Star` dev traits + roster youth (freshman/soph share). (Future: also facilities-grade headroom from MySchoolTrackingTable.)
- **Roster NIL** → value at retention risk: high-OVR non-senior starters. Uses real `AbsoluteTransferChance` when populated (≥ 0); in preseason (−1) falls back to a roster-value proxy and *labels it as such*.
- **Recruits NIL** → unmet roster needs: the Thin/Critical groups and two-year holes the health engine already flags.
- **Staff** → recruiting-need intensity + NIL demand pressure (staff cuts demands, relieving a stretched Roster NIL) + a small credit for compounding "+DP"; reduced when current spend/coordinator budgets are already high.

**Normalization:** scores → % with a small floor (nothing shows a misleading 0% unless truly irrelevant) and rounded to whole %. Top score flagged as the marginal-gain callout. Each %'s reason is drawn deterministically from its dominant signal. The split is framed as a heuristic starting point; any signal that's stage-gated (transfer risk in preseason) says so.

---

## UI (decision: dedicated page + top nav)

The analyzed view gains a lightweight top nav — **The Ledger | The Blueprint** — inside the same Almanac shell. The Blueprint page:

- **Masthead:** "The Program Blueprint", budget line ("4,095 of 7,275 Dynasty Points to allocate").
- **The split:** the 4 lines, each a labeled bar (% width), the suggested %, and its one-line reason. Colors are distinct per line but muted to the Almanac palette; status/semantic colors are not reused here.
- **Marginal-gain callout:** the top line, emphasized.
- **Context strip:** where the budget comes from (the grade pillars) and a one-line honesty note that exact game costs are unpublished, so this is a reasoned starting point.

---

## Architecture / scope

- **Parsing:** add a `programResources(teamRow)` extractor (reads budget/remaining/spends/grades/coordinator budgets off the user's Team record). No new tables in v1.
- **Engine:** `src/analytics/blueprint.ts` — `computeBlueprint(resources, groups, roster)` → `{ budget, remaining, spent, lines: [{key,label,pct,score,reason}], topLine }`. Pure, deterministic, unit-tested + golden against the FSU fixture.
- **Wire:** add a `blueprint` field to `AnalyzeResult`; main flattens it.
- **UI:** `App` gains a two-tab state for the analyzed view; new `Blueprint.tsx` screen + a small nav component; token-driven CSS.
- **Prose:** deterministic reasons in v1 (grounded, testable). LLM enrichment of a blueprint summary is a later option.
- **Out of v1:** MySchoolTrackingTable facilities-grade headroom, interactive sliders, per-upgrade catalog (schema table not in the JSON export), multi-season budget-growth planning.
