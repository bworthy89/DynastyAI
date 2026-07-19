# GM Dashboard + concrete NIL amounts + realistic transfers

**Date:** 2026-07-18
**Status:** approved (brainstorm), implementing

## Problem

The GM tab reads like an article (paragraphs per section) and gives NIL advice
in prose with no numbers. The War Room shows a recruit's NIL *expectation* but
no *suggested offer*. And the class plan can say "no transfers this cycle,"
which is unrealistic — every offseason you hit the portal.

## Decisions (confirmed with user)

1. **Per-recruit NIL policy — "fund at expectation, push if needed."**
   - Base offer = the prospect's `NILExpectation` (from the save).
   - Push **above** expectation only for **high-priority targets you're not
     already winning** (contested), scaled by `priority × how-contested`, capped
     at ~140%. (Product of the two factors → a push only when BOTH hold.)
   - Fund in **priority order until the recruit-NIL budget runs out**; the rest
     are tagged **hold**. Expectation of 0 (unknown) → tagged **none** (no number).
   - War Room: each recruit shows its suggested number + tag (*at ask / push /
     hold*). GM tab: the summed recruit-NIL total vs. budget, top targets listed.

2. **Transfers — "attrition + weakest groups," never "none."** Size the portal
   class to departing starters (graduating) + top-ups for the weakest position
   groups, floor of ~2, cap ~5. Named by position with a reason. Labeled as the
   forward-looking offseason portal plan.

3. **GM tab = dashboard, not article.** Numbers first: the Dynasty Points split
   is a spend ledger (bars + point amounts), NIL is a spend table. Each section's
   LLM paragraph is demoted to a collapsible "GM's take," not the main content.

## Where it lives

- `suggestBoardNil(recruits, budget)` — pure, in `recruiting.ts`; sets
  `RecruitView.suggestedNil = { amount, pct, tag }`, returns `{ total, funded }`.
- `recruitNilBudget(blueprint)` — pure, in `gm-plan.ts`; `round(pct% × remaining)`
  of the `recruitsNil` line. Used by `main.ts` (to fund the board) and
  `buildGmPlan` (to display the total-vs-budget), so both agree.
- `main.ts` enriches `board.recruits` with `suggestedNil` **before**
  `applyRecruitingAdvice` (which spreads `{...r}`, preserving it) and before
  `buildGmPlan`.
- Transfer rework in `gm-plan.ts` `classPlan` → always-populated transfer list.
- UI: `GmOffice.tsx` dashboard refactor + `WarRoom.tsx` per-recruit NIL amount.

## Constants (tunable, `recruiting-config.ts` / `gm-config.ts`)

- `NIL_PUSH_MAX = 0.40` (cap 140% of expectation)
- push uses `REC_THRESHOLDS.winnable` (60) as the "winning" cutoff and a
  priority basis of 50→90.
- Transfer class: `TRANSFER_FLOOR = 2`, `TRANSFER_CAP = 5`.

## Testing (TDD)

- `suggestBoardNil`: at-ask when winning, push when high-priority+contested,
  hold when over budget, none when expectation 0, funds in priority order.
- `recruitNilBudget`: pct×remaining of the recruitsNil line.
- transfer plan: always ≥ floor, sized to attrition + weakest, capped, never empty.
- Verify end-to-end against the live save via `inspect-recruits.ts`.
