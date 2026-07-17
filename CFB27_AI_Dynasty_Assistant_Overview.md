# CFB 27 AI Dynasty Assistant

## Product Overview

The **CFB 27 AI Dynasty Assistant** is a Windows desktop companion app for **EA Sports College Football 27 Dynasty mode**.

The app reads a user's dynasty save file, analyzes the full state of the program, and acts as an AI-powered:

- General Manager
- Recruiting Coordinator
- Roster Analyst
- Transfer Portal Advisor
- Program Strategy Advisor
- Dynasty Historian

The core idea is simple:

> **Open your dynasty save, and the app tells you the smartest decisions to make before you advance the week.**

The application should be **read-only by default**, meaning it analyzes the save without modifying or risking corruption of the user's dynasty.

---

## Core Workflow

```text
Launch app
   ↓
Select or automatically detect CFB 27 dynasty save
   ↓
Parse dynasty data
   ↓
Build a structured snapshot of the program
   ↓
Run analytics and decision engines
   ↓
Show personalized recommendations
   ↓
Ask the AI coach questions about the dynasty
```

The app can potentially understand:

- Current roster
- Player ratings and development traits
- Recruiting targets
- Recruiting hours
- Depth chart
- Transfer risk
- NFL departure risk
- NIL data
- Program Points
- Facilities
- Coaching staff
- Pipelines
- Schedule
- Results
- Program prestige
- Historical trends
- Dynasty history

---

# Product Vision

The finished product should feel like this:

> **You load your College Football 27 dynasty, and the app becomes your personal GM, recruiting coordinator, roster analyst, and strategic advisor—using your actual save data to tell you exactly what decisions matter most.**

The strongest version of the product is not just an AI chatbot.

It is a **data-driven dynasty intelligence platform with AI as the conversational interface**.

---

# Main Screens and Features

## 1. Dynasty Dashboard

The home screen gives the user a high-level overview of the program.

Example:

```text
South Carolina
2028 · Week 7
Record: 6-1
National Rank: #14

Program Prestige: 4.5★
Remaining Program Points: 37
Recruiting Hours Available: 320
Roster Health: 78/100
Recruiting Class Rank: #18
```

The most important section is:

### This Week's Priorities

Example:

1. Increase investment in a four-star cornerback.
2. Stop spending resources on a five-star quarterback with poor odds.
3. Recruit at least one offensive tackle immediately.
4. Monitor the backup quarterback's transfer risk.
5. Consider saving remaining Program Points.

The dashboard should answer:

> **What are the five most important things I need to do before advancing the week?**

---

## 2. Weekly Coach Briefing

Every time the save changes, the app creates a personalized weekly report.

Example:

### Week 8 Coach Briefing

#### Urgent Recruiting Battle

You are currently second for 4-star CB Marcus Hill. Georgia still leads, but you are gaining influence faster.

**Recommendation:** Increase your recruiting investment from 35 to 50 hours.

#### Future Roster Warning

You currently have five offensive tackles, but two are seniors and one has elevated NFL departure risk.

**Recommendation:** Sign two offensive tackles this cycle.

#### Transfer Watch

Backup QB Tyler Evans has a 61% transfer probability and is third on the depth chart.

**Recommendation:** Prepare for his departure unless his role changes.

The briefing should feel like a morning report from the user's coaching staff.

---

## 3. Recruiting War Room

This should be one of the signature features.

Every recruit on the user's board is scored using a combination of:

- Talent
- Roster need
- Future depth
- Scheme fit
- Pipeline advantage
- Chance of winning the recruitment
- Recruiting resource cost
- Development potential
- Program value

Example:

| Priority | Recruit | Position | Status | Recommendation |
|---|---|---|---|---|
| 96 | Marcus Hill | CB | 2nd | Go all-in |
| 92 | Damien Carter | RG | 4th | Offer now |
| 81 | Trey Wilson | DT | 1st | Maintain |
| 34 | Isaiah Brooks | QB | 4th | Drop |

The assistant should explain **why** each recommendation is made.

Example:

> Although Isaiah Brooks is a five-star quarterback, you already signed two blue-chip quarterbacks over the previous two cycles and currently have three underclassmen at the position. Your recruiting resources would create more program value at offensive tackle or cornerback.

---

# Recruiting Priority Engine

A recruit's overall priority can be calculated using a weighted model such as:

```text
Recruit Priority Score =
    Talent Value
  + Roster Need
  + Future Depth Risk
  + Scheme Fit
  + Pipeline Advantage
  + Recruitment Viability
  + Development Potential
  + Resource Efficiency
```

Example components:

```text
Talent Score:               88
Roster Need Score:          96
Future Depth Score:         93
Scheme Fit Score:           81
Pipeline Advantage:         70
Recruitment Viability:      76
Development Potential:      90
Resource Efficiency:        84

Overall AI Priority:        89/100
```

The AI should never invent these values. The analytics engine calculates them, and the AI explains the result.

---

## 4. Roster Planner

The roster planner looks beyond the current season.

For every position group, the app projects:

- Current season
- Next season
- Two seasons ahead

Example:

| Position | Current | Next Year | +2 Years |
|---|---|---|---|
| QB | Good | Good | Thin |
| RB | Elite | Good | Good |
| WR | Good | Thin | Critical |
| OT | Thin | Critical | Critical |
| CB | Elite | Good | Thin |

Clicking a position shows deeper analysis.

Example:

### Offensive Tackle

Current players: 5

Seniors: 2

Possible NFL departures: 1

Projected returning next season: 2-3

Best projected returning overall: 76

**Recommendation:** Sign two offensive tackles, including at least one player capable of competing for immediate playing time.

---

# Roster Health Engine

Every position group receives a health score based on:

```text
Current player count
Quality of starters
Quality of backups
Eligibility remaining
Senior departures
NFL departure risk
Transfer risk
Incoming commits
Recent recruiting
Development traits
Projected future depth
```

Example:

```text
QB:  91/100
RB:  84/100
WR:  73/100
OL:  62/100
DL:  88/100
LB:  79/100
CB:  41/100  CRITICAL
S:   76/100
```

---

## 5. Transfer and NFL Departure Center

The save data appears to expose values such as:

```text
AbsoluteTransferChance
AbsoluteGoProChance
```

That can power a dedicated risk dashboard.

Example:

| Player | Risk | Program Impact |
|---|---|---|
| WR Marcus Cole | 78% NFL | Critical |
| QB Tyler Evans | 61% Portal | Moderate |
| CB Jaylen Smith | 45% NFL | High |

The assistant can then provide contextual advice.

Example:

> Losing Marcus Cole would leave you without a proven WR1 next season. Prioritize signing at least one high-upside receiver and consider giving additional snaps to your younger receivers.

---

## 6. Program Strategy Advisor

The app analyzes:

- Program Points
- NIL investment
- Facilities
- Recruiting investment
- Coaching staff
- Pipelines
- Prestige
- Program grades

It can answer questions such as:

> Where should I spend my next 20 Program Points?

Example:

```text
Recommended allocation

Facilities: 91/100
Recruiting: 84/100
NIL: 73/100
Staff: 65/100
```

Example explanation:

> Facilities provide the best long-term value because your roster currently contains 14 freshmen and sophomores with high development potential. Increasing player development should produce more long-term value than adding additional recruiting resources this season.

---

## 7. Ask Your Dynasty

This is the conversational AI interface.

The user can ask questions such as:

- Should I stop recruiting this quarterback?
- Who should I redshirt?
- What position should I target hardest?
- Can I afford to lose this linebacker?
- Who is most likely to transfer?
- What is the biggest weakness on my roster?
- Should I spend Program Points on NIL or facilities?
- Which recruits give me the best return on recruiting hours?
- Which player should I start?
- What is my biggest roster risk next season?
- Who should I cut or encourage to transfer?
- What position should I recruit two years from now?

The AI should not answer generically.

It should have access to structured tools such as:

```text
getRoster()
getDepthChart()
getRecruitingBoard()
getRecruitDetails()
getPositionProjection()
getTransferRisks()
getNFLDepartureRisks()
getProgramResources()
getSchedule()
getHistoricalSnapshots()
```

---

# Example AI Interaction

User:

> Should I stop recruiting this five-star quarterback?

The AI receives structured context such as:

```text
Current QB room
Eligibility
Overall ratings
Development traits
Transfer chances
NFL departure chances
Recent QB signees
Current recruit rating
Recruiting rank
Pipeline advantage
Current recruiting position
Resources already invested
Resources remaining
```

Then it can respond:

> I would stop pursuing him. Although he is the highest-rated player on your board, you already have three underclassmen at quarterback, including two blue-chip players signed over the last two cycles. You are currently fourth in the recruitment, 1,130 influence behind the leader, and are spending 60 hours per week. Those resources would create significantly more program value at offensive tackle and cornerback.

---

# Technical Architecture

The application should have four main layers.

```text
CFB 27 Dynasty Save
        ↓
Save Parser
        ↓
Normalized Dynasty Data
        ↓
Analytics + Decision Engine
        ↓
AI Dynasty Assistant
```

---

## Layer 1: Save Parser

Use the existing `madden-franchise` ecosystem and CFB 27 schema support to read dynasty saves.

Recommended behavior:

- Read-only by default
- Never overwrite the original save
- Detect supported CFB 27 saves
- Parse tables into structured data
- Handle parser errors safely
- Keep backups and logs separate from game saves

---

## Layer 2: Normalized Dynasty Data

The application should not rely directly on raw franchise tables throughout the entire codebase.

Instead, convert raw data into a clean internal model.

Example domain models:

```text
Dynasty
Team
Player
Recruit
RecruitingBoard
DepthChart
Coach
Schedule
ProgramResources
HistoricalSnapshot
```

This protects the rest of the application from parser changes.

---

# Proposed Data Model

## Dynasty

```ts
interface Dynasty {
  id: string;
  name: string;
  currentSeason: number;
  currentWeek: number;
  userTeamId: string;
  teams: Team[];
  players: Player[];
  recruits: Recruit[];
  recruitingBoard: RecruitingBoard;
  coaches: Coach[];
  schedule: Game[];
  programResources: ProgramResources;
}
```

## Player

```ts
interface Player {
  id: string;
  firstName: string;
  lastName: string;
  position: string;
  overall: number;
  schoolYear: string;
  redshirtStatus: boolean;
  developmentTrait?: string;
  archetype?: string;
  teamId: string;

  transferChance?: number;
  nflDepartureChance?: number;

  baseNilValue?: number;
  currentNilCompensation?: number;

  ratings: Record<string, number>;
}
```

## Recruit

```ts
interface Recruit {
  id: string;
  firstName: string;
  lastName: string;
  position: string;
  stars: number;
  nationalRank?: number;
  positionRank?: number;
  stateRank?: number;

  overall?: number;
  developmentTrait?: string;
  archetype?: string;
  homePipeline?: string;

  dealbreaker?: string;
  motivations?: string[];

  commitScore?: number;
  recruitStage?: string;
  topSchools?: RecruitSchoolInterest[];

  aiPriorityScore?: number;
}
```

## Recruiting Board

```ts
interface RecruitingBoard {
  recruitingHoursAssigned: number;
  recruitingHoursProcessed: number;
  recruitingHoursTotal: number;
  recruits: RecruitBoardEntry[];
}
```

## Recruit Board Entry

```ts
interface RecruitBoardEntry {
  recruitId: string;
  hoursAssigned: number;
  scholarshipOffered: boolean;
  currentRank?: number;
  interest?: number;
  weeklyGain?: number;
  recommendation?: RecruitingRecommendation;
}
```

## Program Resources

```ts
interface ProgramResources {
  programPointBudget: number;
  remainingProgramPoints: number;
  recruitingPointsSpent: number;
  nilPointsSpent: number;
  facilitiesPointsSpent: number;
  staffPointsSpent: number;
  facilitiesLevel?: number;
  prestige?: number;
}
```

---

# Layer 3: Analytics and Decision Engine

This is the most important technical layer.

The AI should not perform raw numerical calculations or guess.

Regular TypeScript code calculates:

- Roster need
- Positional depth
- Recruiting priority
- Future roster risk
- Transfer impact
- NFL departure impact
- Recruiting resource efficiency
- Player replacement difficulty
- Program upgrade priority
- Weekly action priority

Then the AI explains those results.

---

# Example Position Analysis

The decision engine could produce:

```json
{
  "position": "CB",
  "currentRosterCount": 6,
  "seniors": 2,
  "nflDepartureRisks": 1,
  "projectedNextYearCount": 3,
  "incomingCommits": 0,
  "bestReturningOverall": 74,
  "rosterNeedScore": 94,
  "status": "critical"
}
```

The AI then explains:

> Cornerback is your highest-priority recruiting need. You could enter next season with only three scholarship corners, and your best projected returner is rated 74.

---

# Layer 4: AI Coach

The AI receives structured information from the decision engine.

It should not receive the entire raw save file.

Instead, it gets tools and compact context relevant to the user's question.

Example tools:

```text
getDynastyOverview()
getRoster()
getPositionGroup(position)
getDepthChart()
getRecruitingBoard()
getRecruit(recruitId)
getTopRecruitingPriorities()
getTransferRisks()
getNFLDepartureRisks()
getProgramResources()
getWeeklyBriefing()
getSchedule()
getHistoricalSnapshots()
```

---

# Historical Dynasty Memory

The app should store a separate snapshot whenever the save meaningfully changes.

Example:

```text
2028_Week_01
2028_Week_02
2028_Week_03
2028_Week_04
```

This allows the assistant to recognize trends.

Examples:

> You have historically under-recruited offensive line. Over your last four recruiting classes, you signed 13 wide receivers but only six offensive linemen.

> Marcus Hill moved from third to second on your recruiting board this week, but Georgia's advantage increased.

> Your strongest recruiting state over the last five seasons has been Georgia, where 38% of your signees became starters.

---

# Snapshot Data

A historical snapshot should include:

```text
Season
Week
Record
National ranking
Roster
Depth chart
Recruiting board
Committed recruits
Transfer risks
NFL departure risks
Program resources
Schedule results
Program prestige
Position health scores
Weekly recommendations
```

---

# Weekly Priority Engine

Each week, the app should identify the most important decisions before the user advances.

Possible priority categories:

```text
Urgent recruiting battle
At-risk recruit
Future roster shortage
Transfer risk
NFL departure risk
Injury impact
Program resource decision
Staff decision
Schedule opportunity
Visit opportunity
Depth chart issue
Redshirt decision
```

Each issue receives an urgency score.

Example:

```text
Impact:              95
Time sensitivity:    92
Future risk:         88
Decision confidence: 84

Overall urgency:     91/100
```

The dashboard then shows the highest-value actions.

---

# Read-Only Safety Policy

The first versions of the application should never modify the CFB 27 dynasty save.

The workflow should be:

```text
Read save
   ↓
Extract data
   ↓
Normalize data
   ↓
Store application snapshot
   ↓
Analyze
   ↓
Recommend
```

Not:

```text
Read save
   ↓
Modify player/recruit/team data
   ↓
Rewrite save
```

Benefits:

- Lower corruption risk
- Easier testing
- Easier debugging
- Clearer product identity
- Better trust
- Cleaner separation from save editors or cheat tools

---

# Recommended MVP

The first version should stay focused.

## MVP Features

1. Save-file import
2. Automatic dynasty detection
3. Dynasty dashboard
4. Roster health analysis
5. Future depth projection
6. Recruiting War Room
7. Transfer risk center
8. NFL departure center
9. Weekly Coach Briefing
10. Ask Your Dynasty AI chat
11. Historical weekly snapshots

---

# MVP Screens

## 1. Save Selection

- Detect supported CFB 27 save files
- Allow manual selection
- Show last opened dynasty
- Show parsing status
- Never modify source file

## 2. Dashboard

- Team
- Season
- Week
- Record
- Rank
- Prestige
- Roster health
- Recruiting overview
- Program resources
- Weekly priorities

## 3. Recruiting War Room

- Recruiting board
- AI priority score
- Roster need
- Talent score
- Recruitment viability
- Resource efficiency
- AI recommendation

## 4. Roster Planner

- Position health
- Current depth
- Future depth
- Seniors
- NFL risks
- Transfer risks
- Incoming commits
- Recommended class needs

## 5. Departure Center

- Transfer risk
- NFL departure risk
- Program impact
- Replacement readiness

## 6. Ask Your Dynasty

- Conversational interface
- Structured tool access
- Context-aware recommendations
- Save-specific answers

---

# Recommended Technology Stack

## Desktop

```text
Electron
React
TypeScript
Vite
```

## UI

```text
Tailwind CSS
shadcn/ui
```

## State Management

```text
Zustand
```

## Local Database

```text
SQLite
```

## Save Parsing

```text
madden-franchise
CFB 27 schema support
```

## AI

```text
OpenAI API or Anthropic Claude
Structured tool calling
```

## Analytics

```text
Custom TypeScript decision engine
```

## Charts

```text
Recharts
```

---

# Suggested Folder Structure

```text
cfb27-dynasty-assistant/
│
├── src/
│   ├── main/
│   │   ├── electron.ts
│   │   ├── ipc/
│   │   ├── saves/
│   │   └── database/
│   │
│   ├── renderer/
│   │   ├── app/
│   │   ├── components/
│   │   ├── features/
│   │   │   ├── dashboard/
│   │   │   ├── recruiting/
│   │   │   ├── roster/
│   │   │   ├── departures/
│   │   │   ├── briefing/
│   │   │   └── ai-coach/
│   │   └── stores/
│   │
│   ├── parser/
│   │   ├── dynasty-parser.ts
│   │   ├── tables/
│   │   ├── resolvers/
│   │   └── normalizers/
│   │
│   ├── domain/
│   │   ├── dynasty.ts
│   │   ├── player.ts
│   │   ├── recruit.ts
│   │   ├── team.ts
│   │   └── program.ts
│   │
│   ├── analytics/
│   │   ├── roster-health.ts
│   │   ├── recruiting-priority.ts
│   │   ├── future-depth.ts
│   │   ├── departure-risk.ts
│   │   ├── program-strategy.ts
│   │   └── weekly-priorities.ts
│   │
│   ├── ai/
│   │   ├── assistant.ts
│   │   ├── prompts/
│   │   ├── tools/
│   │   └── context-builder.ts
│   │
│   └── shared/
│       ├── types/
│       ├── constants/
│       └── utils/
│
├── tests/
├── docs/
├── package.json
├── tsconfig.json
└── README.md
```

---

# Development Philosophy

The project should follow these principles:

1. Build feature by feature.
2. Keep the save parser isolated from the UI.
3. Keep the analytics engine deterministic.
4. Never let the LLM invent calculated values.
5. Keep the save read-only.
6. Build the smallest useful version first.
7. Prefer clear code over unnecessary abstractions.
8. Add complexity only when the product requires it.
9. Store historical snapshots separately from the game save.
10. Make every recommendation explainable.

---

# Suggested Build Phases

## Phase 1: Save Parsing Foundation

Goal:

> Successfully open a CFB 27 dynasty save and extract the user's team and roster.

Tasks:

- Electron shell
- File picker
- `madden-franchise` integration
- Save validation
- User-team detection
- Player extraction
- Basic normalized data model

## Phase 2: Dynasty Dashboard

Goal:

> Show a real dynasty overview from the parsed save.

Tasks:

- Team identity
- Season and week
- Record
- Prestige
- Roster count
- Recruiting overview
- Program resources

## Phase 3: Roster Intelligence

Goal:

> Identify current and future positional needs.

Tasks:

- Position grouping
- Eligibility tracking
- Senior departures
- NFL risk
- Transfer risk
- Future depth projection
- Position health scores

## Phase 4: Recruiting War Room

Goal:

> Rank every recruit by actual program value.

Tasks:

- Recruiting board extraction
- Recruit details
- Current investment
- Position need
- Talent score
- Development score
- Pipeline score
- Recruitment viability
- AI priority score

## Phase 5: Weekly Coach Briefing

Goal:

> Identify the most important decisions before advancing.

Tasks:

- Weekly issue detection
- Urgency scoring
- Recommendation generation
- Dashboard priority cards
- Snapshot comparisons

## Phase 6: AI Coach

Goal:

> Let the user ask natural-language questions about the dynasty.

Tasks:

- Structured AI tools
- Context builder
- Chat interface
- Save-aware responses
- Evidence-based recommendations

## Phase 7: Dynasty Memory

Goal:

> Make the assistant understand trends across seasons.

Tasks:

- SQLite snapshots
- Weekly history
- Recruiting history
- Roster trends
- Player development history
- Long-term program analytics

---

# Long-Term Possibilities

After the MVP is proven, future versions could include:

- Automatic save-file monitoring
- Real-time update detection
- In-game companion overlay
- Recruit comparison tools
- Visit planning
- Schedule-aware recruiting advice
- Advanced NIL strategy
- Coaching staff optimization
- Scheme-fit analysis
- Player development forecasting
- Custom house rules
- Difficulty-aware recommendations
- Multiplayer online dynasty support
- Mobile companion dashboard
- Cloud sync
- Community strategy sharing
- Dynasty reports
- Season recap generation
- Exportable recruiting boards
- Historical program storylines

---

# Final Product Positioning

> **CFB 27 AI Dynasty Assistant is an intelligent desktop companion that reads your College Football 27 dynasty save and helps you make better recruiting, roster, transfer, and program-building decisions using actual save data—not generic advice.**

Its main value proposition is:

> **Know exactly what matters before you advance the week.**
