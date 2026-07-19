# Recruiting Engine Redesign — Design

- **Date:** 2026-07-19
- **Status:** Design validated; ready for implementation.
- **Companions:** `cfb27_mechanics_reference.md` (game-rules ground truth), `dynastyiq_recommendation_engine_spec.md` (architecture spec). This doc adapts the spec to the real, verified CFB27 mechanic and to the existing TypeScript/Electron codebase.

---

## 0. Why this rethink

The shipped War Room modeled recruiting as a **priority ranker + a single NIL money allocator**. That collapsed a **two-currency** system into one, and it optimized the resource you touch *once a year* (NIL) while barely modeling the one you touch *every week* (Hours). The rethink rebuilds recruiting around the actual mechanic: **two independent currencies** — weekly **Hours** and annual **Dynasty Points / NIL** — each with its own constraints, meeting only at the per-recruit recommendation.

### Locked scope decisions (this session)
- **Stack: TypeScript, in the existing app** (adopt the spec's *architecture and discipline*, not its Python/Supabase/Pydantic *stack*). Rationale: robustness = minimizing failure surface; a Python side-service + cloud DB bolted onto a local, read-only Electron app *adds* fragility (interpreter bundling, IPC, data-sync drift). Import the spec's robustness via **zod** (≈ Pydantic), a **widened guardrail**, and **invariant tests**.
- **Blueprint: consume-only (scope a).** Take `recruitNilBudget()` as the input; do not rework `computeBlueprint`'s 4-category recommendation this pass.
- **Projection horizon: 4 years** (config constant `PROJECTION_YEARS`). 4 = the college eligibility clock; every current player's graduation lands inside the window; one recruit's full career arc. Year 5 was noise (redshirt stragglers) beyond this cycle's actionable horizon.
- **Borderline recruits: keep-warm** (cheap maintenance action), not a forced floor and not always zero.

---

## 1. Architecture

**One principle:** code owns every number and constraint; the LLM owns judgment and voice. The LLM emits priorities / weights / tiers / multipliers / rationale; code turns those into hour-splits and NIL amounts, enforces every cap, and never surfaces an un-executable plan.

**Two currencies, meeting only at the recruit:**
- **Time rail** — weekly Hours pool (prestige × window) → the returned/sticky action planner.
- **Money rail** — annual Dynasty Points → Blueprint → Recruiting-NIL budget → per-target offers.

Hours never convert to NIL. A target can be **hours-affordable yet NIL-unaffordable** (or vice versa); a recommendation must clear **both** constraints independently.

**Three questions, three currencies, three caps:**

| Question | Layer | Hard cap (unbuyable by the others) |
|---|---|---|
| **How many** to pursue | Board Composition | 35 board / 35 scholarships / season |
| **How much** to offer | Per-target NIL | Recruiting-NIL budget (Blueprint) |
| **How hard** to work | Hours plan | weekly pool + 50/prospect |

**The 6-layer pipeline (spec layers → codebase):**

| Layer | Status | Home |
|---|---|---|
| L1 Need-Grid (4-yr) | **extend** | new `need-grid.ts` |
| L2 Budget envelope | ✅ mostly free | `RemainingProgramPoints` from save |
| L3 Blueprint split | ✅ consume | `computeBlueprint` / `recruitNilBudget` |
| L4 Per-target NIL | ⚠️ extend | `suggestBoardNil` / `assessTargetNil` |
| L5 Board composition + channel split | 🆕 new | new logic + `transferPlan` |
| L6 Hours distribution | ♻️ rework | `allocateHours` |

Pipeline order: **Need-Grid → Budget/Blueprint → Board Composition (how many) → per-target NIL (how much) ‖ Hours plan (how hard)**.

---

## 2. Verified numbers — the locked config baseline

Source of truth: the **save does not store action costs** (`RecruitingActionBonus` is a runtime table, empty in preseason; no recruiting tuning table). Action costs are game-code constants. Only **Scout / Offer / Visit** are empirically observable (via `RecruitingActionFeedbackEntry.HoursSpent`); influence/pitch/sway costs are booleans/enum with no hours and are **guide-sourced permanently**. All values live in config, tagged confirmed/unconfirmed.

### Weekly hours pool (prestige × window) — collegefootball.gg, validated by Tulane 400 = 2.5★ In-Season
| Stars | Pre-Season | In-Season | Portal |
|---|---|---|---|
| 5 | 1000 | 800 | 1200 |
| 4.5 | 900 | 750 | 1075 |
| 4 | 800 | 650 | 950 |
| 3.5 | 700 | 550 | 850 |
| 3 | 600 | 450 | 725 |
| 2.5 | 500 | 400 | 600 |
| 2 | 450 | 350 | 550 |
| 1.5 | 400 | 300 | 475 |
| 1 | 350 | 275 | 425 |
| 0.5 | 300 | 250 | 350 |
| 0 | 250 | 200 | 300 |

Three **separate** pools by window (not one pool + bonus). Preseason ≈ In-Season × ~1.25, scouting-only. The app reads the live pool from `RecruitingBoard.RecruitingHoursTotal`; this table is the fallback/projection.

### Action costs (hours)
| Action | Hours | Confidence | Basis |
|---|---|---|---|
| Search Social Media | 5 | High | EZG (CFB27) + journal |
| Offer Scholarship | 5 | Med | guides + journal; **returns weekly** |
| Scout (per session, ~3) | 10 | Med | baseline; journal 10s |
| DM / Message Player | 10 | High | CFB27 sell calc + journal |
| Contact Friends & Family | 25 | High | ClutchPoints CFB27 + journal |
| Soft Sell | 20 (~10/motivation) | High | CFB27 sell calc |
| Sway | 30 | Low | CFB26 only; **never save-readable** (enum) |
| Hard Sell | 40 | High | CFB27 sell calc |
| Send the House | 50 | High | 3× CFB27 sources + journal |
| Schedule Visit | ~10, off-cap, returns weekly | Med | ClutchPoints CFB27 |

**Removed: `Contact HS Coaches`** — user-confirmed it does not exist in CFB27 (was invented in the old code).

### Caps & gates (ClutchPoints CFB27, explicit)
Per-prospect **50 → 55 with scholarship → 70** (Always Be Crootin'). Board **35**. Scholarships **35/season**. Visits **≤ 4/week**, on home-game/bye weekends, **off the 50-cap**. **No scholarship offers in preseason** (Week 0+ only).

### Returned vs Sticky buckets (core of the hours planner)
On week advance the pool refreshes full, the game **auto-repeats** last week's plan, and:
- **RETURNED (free to re-decide):** Scouting + Scholarship-offer (5h) + Visit hours.
- **STICKY (auto-repeat until changed):** Influence (Social/DM/F&F/Send the House) + Pitches (Soft/Hard/Sway).

A scholarship = **three separate clocks**: the 5 **hours** return weekly · the board **slot** depletes per-season (35) · the **NIL** points are a standing annual commitment (refunded only on commit-elsewhere / board removal).

### Sell heuristic (tunable, community-tested; not official EA)
Sum the recruit's 3 green-check motivation grades (13-pt scale): **≥ 21 → Hard Sell**, 19–20 situational, **≤ 18 → Send the House**. Hard-sell only motivations you grade well (B+/A); soft-sell the rest.

---

## 3. Layer 1 — The 4-Year Need-Grid (deterministic, no LLM)

New pure module `need-grid.ts` (~200 lines). Projects each **position group** forward 4 years — counting + subtraction.

**Per player, per year — does he stay?**
- **Graduation** — deterministic from `schoolYear` + `RedshirtStatus` (Sr → gone after yr1, Jr → yr2, So → yr3, (RS)Fr → yr4). Redshirt 5th-years are the only spillover past yr4 — capped at the window edge with an `assumptions` note.
- **Draft** — high OVR + draft-eligible → draft-risk tier; uses `AbsoluteGoProChance` when present, else heuristic (**graceful fallback mandatory — these fields are `-1` in preseason**).
- **Portal** — Leave-Risk **tier (Low/Med/High, not fake %)** from NIL shortfall + playing-time + dealbreaker satisfaction; uses `AbsoluteTransferChance` when present, else heuristic.
- **Else** — stays + develops (OVR growth ≈ f(dev trait × facilities grade)).

**Output (reuses existing `Critical…Elite` status thresholds — minimal new tuning):**
```ts
NeedGridYear  { year, projectedDepth, starterOvr, status, surplusDeficit,
                confidence, assumptions[] }   // assumptions REQUIRED
NeedGridGroup { group, years[4], firstNeedYear, channelHint }
AtRiskPlayer  { playerId, group, leaveRisk, reason, yearsOut, suggestedChannel }
```

**Honesty about out-years:** `confidence` = yr1–2 **firm** (actionable), yr3 **soft**, yr4 **speculative** (planning horizon). A deficit = "**the gap to recruit against**" if you do nothing — not a claim you'll be thin. Signal is **when** and **how hard** a hole opens.

**Payoff:** `firstNeedYear` + `channelHint` route each hole — **yr 1–2 → portal** (immediate, NIL-heavy), **yr 3–4 → HS** (development runway). This is the reason for the 4-year horizon. Subsumes the current single-point `windows.plusTwo` (derivable from year 2).

**Recursion note (spec):** playing-time risk depends on projected recruiting (circular). Do not solve perfectly — run in passes (project starters, then flag buried backups as portal risks). Approximate is fine.

---

## 4. The Money Rail (Layers 2 → 5, money side)

**L2 · Budget envelope — consume, don't recompute.** `available = RemainingProgramPoints` (the game's own post-commitment number). Surface committed pieces (`FacilitiesRenewalCostReserved`, coordinators, `NILProgramPointsSpent`) for transparency. **Verify** `RemainingProgramPoints` nets out inherited roster-NIL floors; if not, subtract explicitly per spec.

**L3 · Blueprint — consume (scope a).** `recruitNilBudget()` → the annual **Recruiting-NIL pool** (HS + portal combined). `classifyNilPhase` tilts recruiting-vs-retention (rebuild → recruit, contender → retain).

**L5 · Channel split (new).** Fork the pool into **HS-NIL** and **Portal-NIL** by Need-Grid `channelHint` (yr1–2 → portal weight, yr3–4 → HS weight), with **transfers weighted heavier per slot** (NIL-dominated). Calendar-gated: one annual pool spent in two windows — portal (offseason, first in the cycle) then HS (in-season). Show **planned vs actual** per channel. At Regular-Season Wk 0 the active channel is HS; portal is a reserve line.

**L4 · Per-target NIL — extend `suggestBoardNil` / `assessTargetNil`.**
- **Code** computes the anchor: `expected NIL` from the save (never invented).
- **LLM** proposes a **multiplier in the 0–2× band** + priority + rationale.
- **Code enforces:** **floor rule** (never recommend below a floor you created — live influence penalty that follows him to the roster; default first offer **at expected**, push above only for high-priority + contested); immediate-deduction / refund in the running balance; **sum checks** (Σ HS ≤ HS-NIL, Σ portal ≤ Portal-NIL, both ≤ pool → rebalance or reject).
- Portal is a **per-position reservation in-season**, becoming per-target NIL when the window opens.

---

## 5. Layer 5 — Board Composition: *how many* recruits (separate output)

A distinct recommendation with its own **unbuyable** cap (35 scholarships). Computed **first**, because the count sizes the spread on both other rails.

**Two outputs:**
1. **Top-line class size** — open roster spots = **85-man limit − projected returners** (Need-Grid yr-1 roster) ∩ actual need.
2. **Per-position channel counts** — per group `{ hsCount, portalCount, rationale }`, routed by `channelHint`.

**LLM** proposes counts + per-position rationale; **code enforces** caps (board ≤ 35, HS scholarship targets ≤ 35/season, portal tagged for offseason, HS for in-season). Over-cap → trim lowest-priority, never surface.

**Reuse:** current `transferPlan` = the portal-count half; `UserRecruitTarget` = the HS half; this layer unifies them under one cap and rationale.

---

## 6. Layer 6 — The Time Rail: weekly hours planner

**Intentional deviation from the spec:** the spec frames L6 as a *continuous distributor* (floor every recruit > 0, pour proportionally). CFB27 hours are **discrete actions** on a **returned/sticky** split, and you deliberately don't spread to everyone. So: recommend the **best available action per recruit**, re-decide the **returned** bucket weekly, leave the **sticky** bucket alone unless a race moved. **"Zero" (hold/drop) is a valid recommendation** — we drop the spec's "every recruit > 0" rule on purpose.

**Not every recruit gets hours** — the model is **tiered, not floored**:
- **Real hours** — winnable + contested + high-priority + unscouted-worth-evaluating.
- **Keep-warm** (cheap maintenance, e.g. Social Media 5h / passive scholarship bump) — **borderline** recruits, so rivals don't gain uncontested.
- **Zero** — dealbreaker-fail (unsignable), locked commits (done), low-value long-shots (drop). A recruit with no sticky action and no fresh recommendation genuinely sits at 0 that week — correct play (the 35-scholarship cap forces concentration).

**Two-list UI output:** *This week's fresh decisions* (returned: scout / offer / visit) vs *Standing pitches* (sticky, flagged only when a race shifts).

**Algorithm (code; the LLM's only job is a priority weight):**
1. Live pool + window + sticky commitments → **available**.
2. Per recruit, the **stage-gated ladder** — influence always; pitches @ Top 5; visit @ Top 5 + offer + home/bye.
3. LLM priority weight; code + Need-Grid supply base priority (talent × need × win% × dev).
4. Pick the **cheapest tier that moves the race** for that state: scout → offer → sell/visit → keep-warm → hold/drop.
5. **Selling = grade-vs-motivation match** (code scores; LLM picks which motivation): hard-sell where you grade B+/A (grade-sum ≥ 21), else Send-the-House; **dealbreaker fail → 0**.
6. Enforce caps (≤ 50/55/70, Σ ≤ pool, visits ≤ 4 & off-cap, no preseason offers) → guardrail rebalances.

**Reuse:** builds on `allocateHours` + `ACTION_LADDER` + `pitchesAvailable` (already discrete + stage-gated); refit with locked costs, the returned/sticky split, and grade-vs-motivation selling.

### The scholarship offer = the cross-rail integration point
One offer spends **all three currencies at once**: a **slot** (35/season), **NIL** (immediate deduction, must fit HS-NIL), and **5h** (returned bucket). Its own "Offers this week" sub-list. Recommend only when all gates pass (real target, Week 0+, slots remain, NIL fits) **and** a trigger fires: **Unlock** (at/near Top 5, need the offer to open sells/visits), **Insta-commit** (premium in-pipeline target who may verbal on offer), or **Early-mover** (high-confidence target, NIL at expected to avoid raising the floor). **Conserves slots** — never offers the whole board.

---

## 7. Self-verification — the journal enhancement

Extend `recordWeek` (`recruit-memory.ts`) + `recruit-memory-store.ts` to persist each week's **feedback entries** (`RecruitingActionType` + `HoursSpent`) per recruit, not just `{already, influence}` sums. A **reconciler** compares observed vs config-assumed cost and, for the `unconfirmed` rows (scout/offer/visit), surfaces drift and can adopt observed reality. The Med-confidence numbers become **self-correcting per patch, from the user's own dynasty** — turning the game's hidden constants into a dataset.

**Open policy call (build-time):** adopt an observed cost **immediately**, or only after **N consistent observations**? (responsiveness vs. noise.)

---

## 8. The LLM contract (widened guardrail + zod)

- **LLM emits** (structured JSON, **zod-validated** ≈ Pydantic): priority weights, NIL multipliers, board counts, which motivation to pitch, + rationale. **Never** a final number under a hard constraint.
- **Code enforces:** hours (named action, Σ ≤ pool, ≤ cap, no preseason offer), NIL (Σ ≤ channel budget, floor never dropped), counts (≤ 35/35), dealbreaker-fail → 0. Violation → **rebalance or reject, never surface**.
- Extend the **existing number-allowlist `guardrail.ts`** with the new computed values (action hours, NIL amounts, counts, need-grid years) so prose can only voice real engine numbers.
- Single structured call per cycle; no agent framework (matches the current advisor pattern).

---

## 9. Testing (determinism + invariants)

- **Golden snapshot re-baselined** — 2→4-yr projection is intentional drift (`engine.golden.test.ts`, FSU fixture).
- **Invariant suites** on both distributors: hours (every rec a named action with a known cost; Σ ≤ pool; ≤ cap; no pitch pre-Top-5; no preseason offer; dealbreaker-fail → 0); NIL (Σ ≤ channel budget; floors honored; refund accounting); counts (≤ 35 board / 35 scholarships).
- **Need-grid tests:** deterministic graduation per class; graceful fallback when draft/transfer fields are `-1`; confidence bands per year.
- **Guardrail tests:** an over-budget / over-cap LLM proposal is rebalanced or rejected, never surfaced.
- All pure — `src/analytics` keeps no randomness / clock / I/O; the golden byte-stability invariant holds.

---

## 10. Module map

**New:** `src/analytics/need-grid.ts`, `src/analytics/need-grid-config.ts`, `src/analytics/recruiting-actions-config.ts` (action economy: costs, caps, buckets, gates), board-composition logic.
**Changed:** `recruiting.ts` (per-target NIL floor + channel), `gm-plan.ts` (`allocateHours` rework, channel split, budget-envelope formalized), `recruit-memory.ts` + `recruit-memory-store.ts` (feedback-entry journal + reconciler), `guardrail.ts` (widened checks + allowlist), `src/ai/*` advisors (structured JSON + zod).
**Tests:** golden re-baseline + invariant suites.

---

## 11. Build order

1. **Probe the save** for recruit **motivations + dealbreaker** and **My School per-category grades** — the open dependency that gates grade-vs-motivation selling (§6). **RESOLVED 2026-07-19 (`src/cli/inspect-motivations.ts`):** `Player.RecruitingDealbreaker` + `IdealRecruitingPitch` are clean enums on all 4101 recruits pre-scout → the **dealbreaker hard gate is buildable now**; `Motivation1/2/3` are **UNUSED in CFB27** — `"0000"` even on offered/visited board recruits at Regular-Season Wk 2 (verified on the live OneDrive Tulane save, 21 targets). My School grades are letter enums on the Team record (`ProgramPoints{StadiumAtmosphere,BrandExposure,ProgramTraditions,ConferencePrestige}Grade`). **Selling is therefore dealbreaker-centered:** use `RecruitingDealbreaker` (must-satisfy + hard gate) + `IdealRecruitingPitch` (best positive angle) as the two reliable motivation signals — the 3rd green-check has no known source and isn't required. **Remaining build sub-task:** map each dealbreaker/pitch enum → its grade source (ConferencePrestige/BrandExposure/StadiumAtmosphere/ProgramTraditions are team grades; ProximityToHome/PlayingTime are per-recruit; ChampionshipContender/CoachPrestige/PlayingStyle/ProPotential TBD). Also confirmed from this save's feedback entries: F&F 25h, `GenericHoursAction_First` 5h, `OFFERSCHOLARSHIP`/`SCHEDULEVISIT` 0h-logged, `VisitRecruitsSchool` 50h.
2. Config baseline (`recruiting-actions-config.ts`, `need-grid-config.ts`).
3. Need-Grid (L1).
4. Board Composition (L5, counts).
5. Money rail (L2–L4 + channel split).
6. Hours rail (L6) + scholarship-offer integration.
7. Journal enhancement + reconciler (§7).
8. Guardrail / LLM contract + zod (§8).
9. Tests + golden re-baseline (§9).

---

## Appendix — data-source notes (for future sessions)

- **App reads raw saves directly** (`franchiseSaveProvider`, primary) or an export folder (`jsonFolderProvider`, needs an external tool like **PocketScout** to dump JSON — the app does **not** export). Recruits live in the save; no DB needed at a ≤35 board.
- **Empty board** = either between-cycles (`NFLSeason`) **or** Regular-Season Wk 0 (targets not yet added). Either way no live `RecruitingActionFeedbackEntry` rows. A save taken **after** the board is built (weeks 1+) is required to ground-truth per-action hours.
- **Allocated actions** live in `RecruitingActionFeedbackEntry` (uid 2349105625) via `UserRecruitTarget.RecruitingFeedback → RecruitingActionFeedbackEntry[]` — **not** `ProspectHoursSpentCurrent` (reads ~0).
- Probe tools: `src/cli/inspect-feedback.ts`, `inspect-actions.ts`, `inspect-phase.ts`, `inspect-recruits.ts` (all read-only).
</content>
</invoke>
