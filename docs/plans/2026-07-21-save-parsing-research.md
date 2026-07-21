# Save-parsing correctness & parity — research findings

**Date:** 2026-07-21
**Scope:** Correctness & parity of the save-parsing layer (`src/parser` + the field/enum
assumptions in `src/domain` / `src/analytics`). Both *structural* parity (the two
`RecordProvider` paths agreeing) and *semantic* mapping (field/enum names meaning what the
code thinks). Robustness/performance were explicitly out of scope.

## TL;DR

- The alarming-looking **schema version gap is benign**. The save declares schema **major
  814**; `madden-franchise` bundles/loads **468**; the community "472" schema is essentially
  identical to 468 for everything we read. Verified exhaustively — not a correctness problem
  today.
- The real correctness problem is a handful of **enum values reverse-engineered by
  elimination that were never checked against the schema shipping in `node_modules`**. A
  single automated check finds them all. Confirmed: InjuryStatus (bug), TraitDevelopment
  (bug), RecruitStage `Battle` (blank), GameStatus (loose), ScholarshipStatus (loose).
- Structural parity is **not broken today** but has one latent hazard (the raw provider's
  ref allowlist) and one silent divergence (decode-throw field drop). `madden-franchise`
  exposes native APIs that fix both and retire hand-rolled code.
- **Highest-leverage improvement: a schema-derived guard test** — it's cheap (the schema is
  in `node_modules`), it found 5 real issues in one pass, and it prevents this whole class of
  bug from recurring.

## Method

Three parallel streams:
1. **Structural parity** — traced every `refRecord` call site + both provider implementations.
2. **Semantic mapping** — cataloged every raw field name (~100) and enum value-set (~16) the
   engine depends on, and how each is (un)guarded.
3. **External capability + schema audit** — read the installed `madden-franchise@4.3.1` API,
   and diffed the app's actual read-surface against the real schemas (468 bundled, 472
   community file), opening the live Tulane save to confirm.

## Finding 1 — Schema versioning is benign (verdict: no action needed to decode)

| Schema | Where | Version |
|---|---|---|
| What the **save declares** | `franchise.expectedSchemaVersion` | major **814** |
| What the app **loads** | `madden-franchise` bundled `C27_468_2.gz` | major **468** |
| The **community file** | `C:\Users\bwort\Downloads\C27_472_0\C27_472_0` (uncompressed JSON, 32 MB) | major **472** |

Despite the 346-version gap, schema **468 decodes every field the app reads correctly**
(verified: real player names/OVR/position; recruiting-action enum). Diffing the app's
read-surface across 468 vs 472: **zero field drift, zero enum drift** — byte-identical for
every field and enum we touch. 472 only adds ~13 tables the app doesn't use.

**Why:** franchise table/enum *layouts* are stable across many versions; the version *number*
churns each title update. **Caveat:** the "raw == JSON byte-identical" verification in the
project memory proves the two *paths* agree (PocketScout's exporter also uses ~468), **not**
that either is correct vs. the true 814 layout — but since the layout is stable, current
fields are fine. The residual risk is purely *future* fields at shifted offsets, today with
zero detection.

**Actions:**
- Keep the 472 file as a convenient **offline, greppable catalog** (it is not a decode fix).
- Optionally **surface the version gap** (log `expectedSchemaVersion` vs loaded) so real
  future drift becomes visible instead of silent. `madden-franchise` supports pointing at a
  specific schema via `FranchiseFileSettings.schemaOverride` / `schemaDirectory` if ever needed.

## Finding 2 — Structural parity: not broken, two exposures

The raw-save provider (`franchiseSaveProvider`) is the **primary production path**; the JSON
folder provider is secondary. Today they agree, but:

- **Latent hazard — the ref allowlist.** `franchiseSaveProvider.refRecord` can only resolve a
  reference into a table in `PRELOAD_UNIQUE_IDS`; `jsonFolderProvider.refRecord` resolves into
  *any* table. The allowlist is currently *exactly* the closure of all 18 `refRecord` targets,
  so nothing is broken — but it's hand-maintained with **no test**. The first future ref into
  an unlisted table will work on JSON and **silently return `null` on the raw path**. Deepest
  chains (6-hop War Room board, 4-hop Coach advisor) mean one missing link zeroes a feature.
- **Silent divergence — decode-throw field drop.** `extractRows` (franchise-source.ts:76-81)
  silently drops any field whose getter throws; JSON keeps it. Coerced to `0`/`""` downstream,
  so it never crashes — it just produces a different number on one path. Would slip past smoke
  tests.

**The library already solves these** (`madden-franchise@4.3.1`):
- `file.getReferencedRecord(refString)` → `{tableId, rowNumber}` — canonical ref decode
  (retires hand-rolled `decode-ref.ts`; CLAUDE.md says "never hand-parse" refs).
- `file.getTableById(tableId)` → **any** table — resolve refs into non-preloaded tables,
  closing the allowlist gap.
- `field.isReference`, `record.getReferenceDataByKey(key)`, `file.getReferencesToRecord()`
  (reverse lookup).

## Finding 3 — Semantic mapping: thin guards, verified bugs

~100 raw field names + ~16 enum value-sets are **scattered inline string literals**; the
`num/str/bool` coercers are copy-pasted across 8 files. Only `recruiting-actions-config.ts`
is properly sourced (confidence + provenance tags). **No test asserts a field exists or that
an enum value is real.** Verified issues against current code and the real schema:

| Issue | Current code | Schema reality | Severity |
|---|---|---|---|
| **InjuryStatus** | `HEALTHY = {"", invalid_, healthy, none, probable}` (snapshot.ts:61) — none are real members | `Injured, Uninjured, EarlyReturn, Undiagnosed`; healthy = **Uninjured** | 🔴 healthy players flagged injured |
| **TraitDevelopment** | `DEV_VALUE` = {College_Star, College_Impact, Normal} (recruiting-config.ts:23) | + `College_Elite`, `Hidden` | 🔴 `College_Elite` prospects undervalued |
| **RecruitStage** | substring match (recruiting.ts:69) handles Soft/Hard/Signed; only `Battle` falls through | `Top10/Top5/Top3/Battle/SoftCommitted/HardCommitted/Signed/Invalid` | 🟠 `Battle` renders blank |
| **GameStatus** | `status !== "" && !== "Unplayed"` = played (schedule.ts:126) | played = `AwayWon/HomeWon/Tied/StatsReported`; also `Unscheduled/AwayScheduled/HomeScheduled` | 🟠 scheduled games miscounted as played |
| **ScholarshipStatus** | `!== "None" && !== ""` = has scholarship (gm-plan.ts:324,338) | `None/Revoked/New/Offered/Committed/Invalid` | 🟡 `Revoked`/`Invalid` count as offered |
| **`Invalid` sentinel** | exact-match checks assume one spelling | `Invalid` (RecruitStage/ScholarshipStatus/SeasonWeekType) vs `Invalid_` (Intensity/GameStatus/DominantArchetype) | 🟡 inconsistent across enums |
| **CurrentStage** | STAGE_LABELS assumes ~9 stages (normalize-season.ts:7) | only `PreSeason/NFLSeason/OffSeason`; finer typing is a *separate* `SeasonWeekType` field | 🟡 conflated; extras harmlessly never match |

**Confirmed correct (reduces worry):** all ~100 field names exist in both schemas; grade
spellings `Aplus…F` are right; `RecruitingActionType` matches exactly (the DM-the-Player /
`ContactHighSchoolCoaches`=6 reconstruction is **schema-validated**); `Intensity: Sway` is a
real member.

**Root cause:** enum values guessed by elimination (the DM-the-Player pattern), never checked
against the schema that ships in `node_modules`.

## The opportunity — a schema-derived guard

The schema (a) ships in `node_modules/madden-franchise/data/schemas/27/C27_468_2.gz` (gzipped
JSON), (b) is what the decoder actually uses, and (c) enumerates every table's fields and every
enum's members. A guard test that compares the app's field/enum assumptions to the schema:
- needs **no save file** — CI-friendly, offline;
- **fails loudly** if EA/a patch renames a field or changes an enum the code relies on;
- turns the ~100 scattered literals into a checked contract.

This research effectively ran that guard once by hand and it surfaced **5 real issues** the
golden snapshot + four enum-behavior tests all missed.

## Ranked options

| # | Improvement | Kills | Size |
|---|---|---|---|
| A | Fix the confirmed enum bugs (InjuryStatus, TraitDevelopment, Battle, GameStatus, ScholarshipStatus) | Live bugs | small |
| B | `refRecord` → native `getReferencedRecord` + `getTableById`; close the allowlist gap | Latent parity hazard + manual upkeep | small |
| **C** | **Schema-derived guard test** | The entire unguarded semantic layer | medium |
| D | Make decode-throw observable (diagnostic count) instead of silent drop | Parity divergence #2 | small |
| E | Centralize field names + coercers into one module | Enables C, stops copy-paste | medium |
| F | Differential parity test (both providers, same save → identical output) | Locks parity so it can't regress | medium |
| G | Surface the schema-version gap (log 814 vs 468) | Makes future drift visible | tiny |

## Decision & build plan (chosen: doc + guard + fixes = A + C)

1. **Guard (C).** Add a bundled-schema loader + an assumptions manifest + a guard test that
   validates every field/enum the engine depends on against the schema. The old InjuryStatus
   assumptions make it fail first (proof of value); fixing them makes it pass.
2. **Fixes (A), each via TDD** with the *real* schema value:
   - InjuryStatus: healthy = `Uninjured`.
   - TraitDevelopment: add `College_Elite` (and `Hidden`).
   - RecruitStage: map `Battle`.
   - GameStatus: played = allowlist of terminal states.
   - ScholarshipStatus: exclude `Revoked`/`Invalid`.
3. **Follow-ons (not in this pass):** B (native ref parity), D, E, F, G.

## Appendix — authoritative enum members (schema 468 ≡ 472)

- **InjuryStatus:** `Injured=0, Uninjured=1, EarlyReturn=2, Undiagnosed=3`
- **TraitDevelopment:** `Normal=0, College_Impact=1, College_Star=2, College_Elite=3, Hidden=4`
- **RecruitStage:** `Top10=0, Top5=1, Top3=2, Battle=3, SoftCommitted=4, HardCommitted=5, Signed=6, Invalid=8`
- **ScholarshipStatus:** `None=0, Revoked=1, New=2, Offered=3, Committed=4, Invalid=6`
- **Intensity:** `SoftSell=0, HardSell=1, Sway=2, Invalid_=4`
- **RecruitingActionType:** `SCOUTING=1, PITCH=2, OFFERSCHOLARSHIP=3, SCHEDULEVISIT=4, SearchSocialMedia=5, ContactHighSchoolCoaches=6, ContactFriendsAndFamily=7, VisitRecruitsSchool=8, SendTheHouse=9`
- **GameStatus:** `Unscheduled=0, Unplayed=1, AwayWon=2, HomeWon=3, Tied=4, AwayScheduled=5, HomeScheduled=6, StatsReported=7, Invalid_=15`
- **SeasonWeekType:** `PreSeason=0, RegularSeason=1, BowlSeason1=2, BowlSeason2=3, BowlSeason3=4, NationalChampionship=5, OffSeason=6, Invalid=8`
- **CurrentStage (SeasonInfo):** `PreSeason=0, NFLSeason=1, OffSeason=2`
- **SchoolYear:** `Freshman=0, Sophomore=1, Junior=2, Senior=3`
- **RedshirtStatus:** `Eligible=0, Ineligible=1, Current=2, Previous=3`
