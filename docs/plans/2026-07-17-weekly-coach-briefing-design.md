# Weekly Coach Briefing — Design

**Goal:** At the start of every dynasty week, greet the coach with a synthesized
briefing — the five things that matter most — pulled from the roster, recruiting,
and blueprint engines, curated and voiced by Claude. Includes week-over-week
change detection ("Auburn *took* the lead", "new injury") via a local snapshot
store.

**Core principle (unchanged):** the engine computes every number and every
candidate signal; Claude only *selects* the top items and *writes* them. It never
invents a recruit, a player, an event, or a number. Guardrails + deterministic
fallback at every step. The game save is never modified — snapshots are written
only to the app's own userData directory.

## Architecture

Five new pieces, layered on the existing engines:

1. **Snapshot** (`src/analytics/snapshot.ts`) — a lean, diff-ready capture of the
   current week's state: per-recruit influence/lead/rival/priority/scholarship,
   per-roster-player overall/injury flags, and blueprint budget remaining. Keyed
   by `(dynastyYear, week)` from SeasonInfo (`CurrentYear`, `CurrentWeek`).

2. **Snapshot store** (`electron/snapshot-store.ts`) — persists snapshots per
   dynasty as JSON under `app.getPath("userData")/snapshots/<dynastyKey>.json`.
   Dynasty key = normalized user team name (pragmatic; two simultaneous dynasties
   with the same team would merge — acceptable for v1). On open: load the latest
   snapshot strictly *before* the current `(dynastyYear, week)`, diff against it,
   then upsert the current snapshot (keep last ~24).

3. **Signals** (`src/analytics/briefing-signals.ts`) — `buildSignals(current,
   prior, analysis, board)` → `Signal[]`. Each signal has a category
   (urgent/opportunity/roster/recruiting/program), an urgency 0–100, grounded
   facts, and a deterministic fallback headline.
   - **Change-based** (need prior): `rival-took-lead`, `you-took-lead`,
     `new-injury` (starter-level OVR + thin group backup), `new-commit`.
   - **State-based** (always): `trailing-battle` (high-priority target you trail),
     `opportunity` (you lead / few offers — sharpens in-season), `roster-hole`
     (group projecting Critical with departures), `program` (blueprint top call),
     `recruiting-alloc` (move hours, in-season).

4. **Compose** (`src/ai/coach-briefing.ts`) — `composeBriefing(signals, ctx,
   client?)`. Claude picks the top ~5 (always including the single most urgent;
   aims for category variety) and writes each as `{category, title, body}` plus a
   one-line week header, in a coach's morning-report voice. Guardrails: item must
   reference a provided signal id (no invented subjects); numbers ⊆ that signal's
   facts; category in-set. Failing items are dropped and backfilled from the
   deterministic top-by-urgency list. No key / API error → fully deterministic
   briefing.

5. **UI** (`src/renderer/screens/Briefing.tsx`) — the new **default** landing tab
   ("The Briefing"), before the Ledger. Week header + ~5 cards with a category
   chip, title, body; provenance footer; first-run empty state ("advance a week
   and reopen to see what changed").

## Supporting changes

- `analyzeFromProvider` returns `week` and `dynastyYear` (additive).
- `RecruitView.influence` gains `topRivalName` (the leading rival's school) —
  enriches the War Room too ("you trail Auburn 59–67").
- `AnalyzeResult` gains `briefing: BriefingView`.
- Snapshot extraction + save happen in `electron/main.ts` around the existing
  analysis; the briefing reuses the one shared Anthropic client.

## Testing

- `briefing-signals.test.ts`: rival-took-lead fires only on a real lead flip;
  new-injury fires on healthy→injured for a starter; trailing-battle ranks by
  urgency; empty prior yields state-only signals.
- `coach-briefing.test.ts` (mock client): valid overlay; invented-subject dropped;
  invented-number dropped + backfilled; no client → deterministic.
- `snapshot-store` diff/upsert semantics (pure function, no fs) if extracted.
