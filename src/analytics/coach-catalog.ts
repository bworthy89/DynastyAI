// The CFB27 coach talent-tree CATALOG — hardcoded because it does NOT live in the
// dynasty save. Probing the live save (see src/cli/inspect-talents.ts) proved the
// TalentSubTreeStatus rows carry only unlock STATE (Locked/NotOwned/Purchasable/
// Owned) + CoachPointsSpent — no tree or node NAMES, and no definition table holds
// them either. Names, per-tier costs, unlock requirements and effects are published
// design data (collegefootball.gg/coach-skills), transcribed here. The live save
// still supplies everything stateful: which tree is active (= Coach.DominantArchetype,
// slot 0), what's purchasable, and points spent — so recommendations stay grounded.

export type TreeCategory = "recruiting" | "development" | "gameday" | "program";
export type TreeShape = "position" | "scheme" | "flat";

export interface CatalogTree {
  key: string;
  name: string;
  category: TreeCategory;
  shape: TreeShape;
  unlock: string; // requirement text; "" = available from the start
  perk: string; // the archetype perk (owning the tree)
  maxTier: number; // deepest tier in a branch (1 for flat perk trees)
  tierCosts: number[]; // CP for each tier (index 0 = tier 1), general branches
  kpTierCosts?: number[]; // cheaper Specialists (K/P) costs where they differ
  branches: string[]; // branch labels (position/scheme), or perk names for flat trees
  nodeLadder?: string[]; // tier node names shared across all branches (uniform trees)
  branchNodes?: Record<string, string[]>; // per-branch tier names (irregular trees)
  archetypes: string[]; // DominantArchetype values that select this as the active tree
  gated?: "mvp" | "madden"; // externally gated — never auto-recommend unlocking
}

// The eight position branches, in the catalog's fixed order.
const POS = [
  "Passing Game (QB)",
  "Running Game (RB)",
  "Receiving Game (WR/TE)",
  "Blocking (OL)",
  "Defensive Line (DL)",
  "Linebackers (LB)",
  "Secondary (DB)",
  "Specialists (K/P)",
];

export const COACH_TREES: CatalogTree[] = [
  // ---- Base archetypes (available from the start) --------------------------------
  {
    key: "recruiter",
    name: "Recruiter",
    category: "recruiting",
    shape: "position",
    unlock: "",
    perk: "Double XP for signing a recruit",
    maxTier: 4,
    tierCosts: [8, 8, 8, 8],
    branches: POS,
    nodeLadder: ["Advanced Look", "Magnetic Personality", "Portal King", "Persuasive Personality"],
    archetypes: ["recruiter"],
  },
  {
    key: "tactician",
    name: "Tactician",
    category: "gameday",
    shape: "position",
    unlock: "",
    perk: "Extra XP for each win",
    maxTier: 4,
    tierCosts: [20, 20, 20, 20],
    branches: [...POS.slice(0, 7), "Crosstraining"],
    // ratings boosts differ per branch, so store them explicitly
    branchNodes: {
      "Passing Game (QB)": ["Mobile QB Boost", "Passing QB Boost", "Mobile QB Boost 2", "Passing QB Boost 2"],
      "Running Game (RB)": ["RB Boost", "RB Boost 2", "RB Boost 3", "RB Boost 4"],
      "Receiving Game (WR/TE)": ["WR/TE Boost", "WR/TE Boost 2", "WR/TE Boost 3", "WR/TE Boost 4"],
      "Blocking (OL)": ["Pass Block Boost", "Run Block Boost", "Finesse OL Boost", "Power OL Boost"],
      "Defensive Line (DL)": ["DL Boost", "DL Boost 2", "DL Boost 3", "DL Boost 4"],
      "Linebackers (LB)": ["LB Boost", "LB Boost 2", "LB Boost 3", "LB Boost 4"],
      "Secondary (DB)": ["DB Boost", "DB Boost 2", "DB Boost 3", "DB Boost 4"],
      Crosstraining: ["Cross Train OL as DL", "Cross Train DL as OL", "Cross Train WR as DB", "Cross Train DB as WR"],
    },
    archetypes: ["tactician"],
  },
  {
    key: "motivator",
    name: "Motivator",
    category: "development",
    shape: "position",
    unlock: "",
    perk: "Gain XP whenever a player levels up",
    maxTier: 4,
    tierCosts: [15, 20, 25, 30],
    kpTierCosts: [10, 10, 15, 15],
    branches: POS,
    nodeLadder: ["Extra Gear", "Hot Hand", "Put In Work", "Locked In"],
    archetypes: ["motivator"],
  },
  {
    key: "ceo",
    name: "CEO",
    category: "program",
    shape: "flat",
    unlock: "Win two national championships · spend 500 in any archetype",
    perk: "12,500 bonus XP for playoff wins",
    maxTier: 1,
    tierCosts: [40],
    branches: [
      "Gainz Getter",
      "Second Chance Keeper",
      "Lasting Impression",
      "More The Merrier",
      "Gasoline",
      "Last Dance",
      "Dream School",
      "Bundle Discount",
      "Senior Superlatives",
    ],
    archetypes: ["ceo"],
  },
  {
    key: "program-builder",
    name: "Program Builder",
    category: "program",
    shape: "flat",
    unlock: "Win 5 playoff games · spend 75 in any tree",
    perk: "Bonus XP when a school grade or prestige increases",
    maxTier: 3,
    tierCosts: [16, 16, 16],
    branches: [
      "Stability Improvements",
      "Set The Tone",
      "Roster Retention",
      "High Integrity",
      "Faster Progression",
      "Relationship Builder",
      "Strong Roots",
    ],
    branchNodes: {
      "Stability Improvements": ["Forever Home", "Deal Sweetener", "Cream Of The Crop"],
      "Set The Tone": ["Home Field Advantage", "Road Warriors", "Not Intimidated"],
      "Roster Retention": ["Best Advice", "Let's Run It Back", "Delay Sunday"],
      "High Integrity": ["Gift Of Gab", "Roster Retainer", "Full Refund"],
      "Faster Progression": ["Smart Goals", "Portal Preview", "Friends & Family Discount"],
      "Relationship Builder": ["Invest", "Making Inroads", "Share The Wealth"],
      "Strong Roots": ["Giving Back", "Household Name", "Hometown Discount"],
    },
    archetypes: ["programbuilder", "program-builder"],
  },

  // ---- Elite / hybrid archetypes (unlocked with progress) ------------------------
  {
    key: "elite-recruiter",
    name: "Elite Recruiter",
    category: "recruiting",
    shape: "position",
    unlock: "Sign two top-5 recruiting classes · spend 50 in Recruiter",
    perk: "",
    maxTier: 4,
    tierCosts: [12, 12, 12, 12],
    branches: POS,
    nodeLadder: ["Ideal Situation", "Upsell", "Most Influential", "Always Be Crootin'"],
    archetypes: ["eliterecruiter", "elite-recruiter"],
  },
  {
    key: "scheme-guru",
    name: "Scheme Guru",
    category: "gameday",
    shape: "scheme",
    unlock: "Win 8 top-25 games · spend 200 in Tactician",
    perk: "",
    maxTier: 4,
    tierCosts: [30, 30, 30, 30],
    branches: [
      "Fast Tempo (O)",
      "Pass Game (O)",
      "Ground & Pound (O)",
      "Discipline (O)",
      "Fast Tempo (D)",
      "Pass Game (D)",
      "Ground & Pound (D)",
      "Discipline (D)",
    ],
    branchNodes: {
      "Fast Tempo (O)": ["Battery Pack", "Caught Napping", "On Their Heels", "Tipped Your Hand"],
      "Pass Game (O)": ["Take What's There", "Chew Up Yards", "Stretch The Field", "We See You"],
      "Ground & Pound (O)": ["Wear 'Em Down", "Demoralizing", "Keep Blocks Longer", "To The Whistle"],
      "Discipline (O)": ["Hater Blockers", "Teflon", "Polished", "Clean Sheet Offense"],
      "Fast Tempo (D)": ["Gas Tank", "Not So Fast", "Cardio Kings", "Camouflaged Coverage"],
      "Pass Game (D)": ["Puncher's Chance", "No Mid Here", "Nothing Deep", "Master Of Disguise"],
      "Ground & Pound (D)": ["Keep 'Em Coming", "Fresh Legs", "Hands Off", "He Shed"],
      "Discipline (D)": ["Unfriendly Confines", "Too Loud???", "No Free Yards", "Clean Sheet Defense"],
    },
    archetypes: ["schemeguru", "scheme-guru"],
  },
  {
    key: "master-motivator",
    name: "Master Motivator",
    category: "development",
    shape: "position",
    unlock: "Have 5 players drafted · spend 200 in Motivator",
    perk: "",
    maxTier: 4,
    tierCosts: [25, 30, 35, 40],
    kpTierCosts: [15, 15, 20, 20],
    branches: POS,
    nodeLadder: ["Quick Recovery", "Icy Veins", "Family Atmosphere", "Everybody Eats"],
    archetypes: ["mastermotivator", "master-motivator"],
  },
  {
    key: "architect",
    name: "Architect",
    category: "development",
    shape: "position",
    unlock: "Win 4 rivalry games · spend 200 in Motivator · spend 200 in Tactician",
    perk: "400 bonus XP when a player maxes a skill cap",
    maxTier: 4,
    tierCosts: [15, 20, 25, 30],
    kpTierCosts: [10, 10, 15, 15],
    branches: POS,
    nodeLadder: ["Can't Stop, Won't Stop", "Star Maker", "Limitless", "Put A Ring On It"],
    archetypes: ["architect"],
  },
  {
    key: "strategist",
    name: "Strategist",
    category: "recruiting",
    shape: "position",
    unlock: "Win 4 bowl games · spend 200 in Tactician · spend 200 in Recruiter",
    perk: "1,500 bonus XP for each prospect visiting for a win",
    maxTier: 4,
    tierCosts: [25, 30, 35, 40],
    kpTierCosts: [15, 15, 20, 20],
    branches: POS,
    nodeLadder: ["Making Friends", "Hospitality", "Lower The Bar", "Mind Reader"],
    archetypes: ["strategist"],
  },
  {
    key: "talent-developer",
    name: "Talent Developer",
    category: "development",
    shape: "position",
    unlock: "2 players drafted in the 1st round · spend 200 in Motivator · spend 200 in Recruiter",
    perk: "3,000 bonus XP when a player is drafted",
    maxTier: 4,
    tierCosts: [25, 30, 35, 40],
    kpTierCosts: [15, 15, 20, 20],
    branches: POS,
    nodeLadder: ["Field Study", "Position Whisperer", "Home Sweet Home", "Pay It Forward"],
    archetypes: ["talentdeveloper", "talent-developer"],
  },

  // ---- Externally gated (never auto-recommended for unlocking) --------------------
  {
    key: "rainmaker",
    name: "Rainmaker",
    category: "program",
    shape: "flat",
    unlock: "Be an MVP+ member",
    perk: "",
    maxTier: 1,
    tierCosts: [15],
    branches: ["Deal Maker", "Budget Booster", "Stay Power", "Contract Incentives"],
    archetypes: ["rainmaker"],
    gated: "mvp",
  },
  {
    key: "visionary",
    name: "Visionary",
    category: "development",
    shape: "flat",
    unlock: "Create a coach in Madden NFL 27 franchise mode",
    perk: "",
    maxTier: 1,
    tierCosts: [15],
    branches: ["Pro Pipeline", "Practice Makes Perfect", "Hot Start", "Signing Bonus"],
    archetypes: ["visionary"],
    gated: "madden",
  },
];

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z]/g, "");

const BY_ARCHETYPE = new Map<string, CatalogTree>();
for (const t of COACH_TREES) {
  for (const a of [t.name, t.key, ...t.archetypes]) BY_ARCHETYPE.set(norm(a), t);
}

/** The active tree for a coach's DominantArchetype (save-verified slot 0), or null. */
export function treeForArchetype(archetype: string): CatalogTree | null {
  if (!archetype) return null;
  return BY_ARCHETYPE.get(norm(archetype)) ?? null;
}

export function treeByKey(key: string): CatalogTree | null {
  return COACH_TREES.find((t) => t.key === key) ?? null;
}

/** Coach-point cost of the next tier in a branch, given how many tiers are already
 *  owned there. Clamps to the deepest tier; uses the cheaper K/P costs when asked. */
export function nextTierCost(tree: CatalogTree, tiersOwned: number, isKP = false): number {
  const costs = isKP && tree.kpTierCosts ? tree.kpTierCosts : tree.tierCosts;
  const i = Math.max(0, Math.min(tiersOwned, costs.length - 1));
  return costs[i];
}

// Which tree categories to favor first, by roster phase.
const PHASE_PRIORITY: Record<string, TreeCategory[]> = {
  rebuild: ["recruiting", "development", "program", "gameday"],
  ascending: ["development", "recruiting", "gameday", "program"],
  contender: ["gameday", "program", "development", "recruiting"],
};
const DEFAULT_PRIORITY: TreeCategory[] = ["development", "recruiting", "gameday", "program"];

/** Ungated trees ordered by how well their category fits the roster phase — used to
 *  suggest which tree to unlock next. */
export function treesForPhase(phase: string): CatalogTree[] {
  const order = PHASE_PRIORITY[phase] ?? DEFAULT_PRIORITY;
  const rank = (c: TreeCategory): number => {
    const i = order.indexOf(c);
    return i === -1 ? order.length : i;
  };
  // Within a category, prefer base trees (available from the start — you can just
  // start spending) over ones still behind an unlock grind, then by name.
  const baseFirst = (t: CatalogTree): number => (t.unlock === "" ? 0 : 1);
  return COACH_TREES.filter((t) => !t.gated).sort(
    (a, b) => rank(a.category) - rank(b.category) || baseFirst(a) - baseFirst(b) || a.name.localeCompare(b.name),
  );
}
