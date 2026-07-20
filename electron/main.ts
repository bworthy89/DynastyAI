import { app, BrowserWindow, ipcMain, dialog } from "electron";
import { existsSync } from "node:fs";
import { join } from "node:path";
import OpenAI from "openai";
import { OpenAiClient } from "../src/ai/openai.js";
import { CachingLlmClient } from "../src/ai/caching-llm.js";
import type { LlmClient } from "../src/ai/llm.js";

// Process-lifetime cache of LLM replies keyed by request content, so re-analyzing
// an unchanged save (Refresh / re-open) makes zero API calls. Lives here (not in
// the per-analysis client) so it survives across analyses.
const llmCache = new Map<string, Record<string, unknown>>();
import { analyzeFromProvider, type RosterAnalysis } from "../src/analytics/engine.js";
import { analyzeRecruiting, suggestBoardNil, collectActionObservations, type RecruitingBoard } from "../src/analytics/recruiting.js";
import { analyzeSchedule } from "../src/analytics/schedule.js";
import { analyzeNation } from "../src/analytics/nation.js";
import { buildTeamSummary } from "../src/analytics/team-summary.js";
import { buildNeedGrid } from "../src/analytics/need-grid.js";
import { buildBoardPlan } from "../src/analytics/board-composition.js";
import { analyzeCoach } from "../src/analytics/coach.js";
import { applyCoachAdvice } from "../src/ai/coach-advisor.js";
import { jsonFolderProvider, type RecordProvider } from "../src/parser/source.js";
import { franchiseSaveProvider } from "../src/parser/franchise-source.js";
import { buildFacts } from "../src/ai/facts.js";
import { BriefingService } from "../src/ai/service.js";
import { LlmProseProvider } from "../src/ai/prose-provider.js";
import { applyRecruitingAdvice } from "../src/ai/recruiting-advisor.js";
import { extractSnapshot, findPrior, upsertSnapshot } from "../src/analytics/snapshot.js";
import { buildSignals } from "../src/analytics/briefing-signals.js";
import { composeBriefing } from "../src/ai/coach-briefing.js";
import { buildGmPlan, recruitNilBudget } from "../src/analytics/gm-plan.js";
import { applyGmAdvice } from "../src/ai/gm-advisor.js";
import { applyBlueprintAdvice } from "../src/ai/blueprint-advisor.js";
import { loadHistory, saveHistory } from "./snapshot-store.js";
import { loadRecruitMemory, saveRecruitMemory } from "./recruit-memory-store.js";
import { recordWeek } from "../src/analytics/recruit-memory.js";
import { loadCostJournal, saveCostJournal } from "./cost-journal-store.js";
import { recordCostWeek } from "../src/analytics/cost-journal.js";
import { loadCachedAnalysis, saveCachedAnalysis } from "./analysis-cache-store.js";
import { GROUP_NAMES } from "../src/analytics/config.js";
import { storeApiKey, clearApiKey, resolveApiKey, keyStatus } from "./api-key.js";
import { startLanServer, type LanServer } from "./lan-server.js";
import QRCode from "qrcode";
import type { AnalyzeResult, AnalyzeStepId, BriefingView, GroupView, LanInfo } from "./api-types.js";

// LAN companion server: the phone/other-PC view. The PC owns the save + parser,
// so it analyzes on demand and serves the result over the LAN, gated by a code.
const LAN_API_PORT = 5175;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no confusable 0/O/1/I
const ACCESS_CODE = Array.from({ length: 6 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join("");
let currentSavePath: string | null = null; // the last save opened on the desktop
let lanServer: LanServer | null = null;
let lastResult: AnalyzeResult | null = null; // the desktop's last analysis, cached for the LAN companion

/** Run the full pipeline and cache the result so the LAN companion can serve it. */
async function runAndCache(provider: RecordProvider, onProgress?: (step: AnalyzeStepId) => void): Promise<AnalyzeResult> {
  lastResult = await analyzeWith(provider, onProgress);
  return lastResult;
}

/** The LAN server's data source. By default it serves the desktop's LAST computed
 *  result (cached), so a phone / second PC gets an INSTANT response instead of
 *  re-parsing the save and re-running every LLM advisor on each request (which had no
 *  progress feedback, so it just hung) — and it stays in sync with what the desktop
 *  shows. `fresh` (the phone's Refresh button) forces a re-read + re-analysis of the
 *  open save; a JSON-folder source isn't re-readable here, so it falls back to cache. */
async function lanAnalyze(fresh: boolean): Promise<AnalyzeResult> {
  if (fresh && currentSavePath) return runAndCache(await franchiseSaveProvider(currentSavePath));
  if (lastResult) return lastResult;
  if (!currentSavePath) throw new Error("Open a dynasty save on the PC first, then refresh here.");
  return runAndCache(await franchiseSaveProvider(currentSavePath));
}

// --- Engine bridge ----------------------------------------------------------
// Runs the pure-TS roster engine + AI briefing layer in the (Node-capable) main
// process and flattens the result into the fixed AnalyzeResult wire contract the
// renderer consumes. Both a raw save file and an exported JSON folder feed the
// same engine via a RecordProvider — file I/O is only available here, never in
// the sandboxed renderer.
async function analyzeWith(
  provider: RecordProvider,
  onProgress?: (step: AnalyzeStepId) => void,
): Promise<AnalyzeResult> {
  try {
    onProgress?.("scoring");
    const analysis = analyzeFromProvider(provider);
    const facts = buildFacts(analysis);

    // One LLM client (if an OpenAI key is available, saved in-app or via env),
    // reused for the ledger prose and every advisor. Guardrails + fallback live
    // in each layer, so a bad key or LLM response never poisons the output.
    const apiKey = resolveApiKey();
    const client: LlmClient | undefined = apiKey
      ? new CachingLlmClient(new OpenAiClient(new OpenAI({ apiKey, timeout: 30_000, maxRetries: 2 })), llmCache)
      : undefined;
    const service = client ? new BriefingService(new LlmProseProvider(client)) : new BriefingService();

    onProgress?.("notes");
    const briefs = await service.brief(facts);
    const briefByGroup = new Map(briefs.map((b) => [b.group, b]));

    const groups: GroupView[] = analysis.groups.map((g) => {
      const brief = briefByGroup.get(g.group);
      return {
        group: g.group,
        name: GROUP_NAMES[g.group],
        count: g.count,
        topOverall: g.topOverall,
        score: g.score,
        status: g.status,
        windows: g.windows,
        graduating: g.graduating,
        bestReturner: g.bestReturner,
        prose: brief?.prose ?? "",
        proseSource: brief?.source ?? "deterministic",
        players: g.players.map((p) => ({
          firstName: p.firstName,
          lastName: p.lastName,
          position: p.position,
          overall: p.overall,
          schoolYear: p.schoolYear,
          redshirt: p.redshirt,
          dev: p.dev,
        })),
        subscores: g.subscores,
      };
    });

    // The recruiting board feeds both the War Room and the weekly briefing; read
    // it once (it returns an empty board rather than throwing if tables are absent).
    onProgress?.("recruiting");
    const board: RecruitingBoard = analyzeRecruiting(provider, analysis.groups);

    // Suggest a NIL offer per board target (fund at expectation, push if needed)
    // within the recruit-NIL budget. Enrich the board BEFORE the advisor (which
    // spreads {...r}, preserving the field) and the GM plan so both surface it.
    const nilPlan = suggestBoardNil(board.recruits, recruitNilBudget(analysis.blueprint));
    board.recruits.forEach((r, i) => {
      r.suggestedNil = nilPlan.suggestions[i];
    });

    // Recruiting view: with a key, the LLM makes the recommendation call + writes
    // the why per recruit (guardrailed, falling back to the deterministic call).
    let recruiting;
    try {
      const advised = await applyRecruitingAdvice(board.recruits, analysis.groups, client);
      recruiting = {
        onBoard: board.onBoard,
        hoursTotal: board.hoursTotal,
        hoursAssigned: board.hoursAssigned,
        recruits: advised.recruits,
        usingLlm: advised.usingLlm,
      };
    } catch {
      recruiting = { onBoard: board.onBoard, hoursTotal: board.hoursTotal, hoursAssigned: board.hoursAssigned, recruits: board.recruits, usingLlm: false };
    }

    // Weekly briefing: snapshot this week, diff against the last stored week, turn
    // the diff + current state into candidate signals, and let the LLM curate/voice
    // them. Best-effort — a failure yields a minimal deterministic briefing.
    onProgress?.("plan"); // briefing + GM + blueprint + coach are the "season plan"
    const briefing = await buildBriefing(provider, analysis, board, client);

    // Board composition (the "how many" rail) — computed here so the SAME HS/portal
    // demand sizes both the GM plan's money split and the Ledger's board plan.
    const roster = analysis.groups.flatMap((g) => g.players);
    const bp = buildBoardPlan(roster);

    // AI GM: the integrated season plan (Dynasty Points, facilities, staff, class
    // shape, hours, NIL). Engine computes every number; the LLM voices the reasoning.
    // The board demand forks the recruit-NIL pool HS vs portal (money rail, L5).
    const plan = buildGmPlan(provider, analysis, board, { hsTotal: bp.hsTotal, portalTotal: bp.portalTotal });
    const advisedGm = await applyGmAdvice(plan, analysis, client); // never throws — falls back internally

    // Week-to-week recruiting memory: cumulative hours invested + influence movement
    // per recruit, persisted so the board keeps continuity across refresh/restart.
    const priorMem = loadRecruitMemory(analysis.team);
    const memResult = recordWeek(
      priorMem,
      analysis.dynastyYear,
      analysis.week,
      advisedGm.plan.hours.allocations.map((a) => ({ name: a.name, already: a.allocated, influence: a.influence ?? 0 })),
    );
    saveRecruitMemory(analysis.team, memResult.memory);

    // Cost journal: record every action the game logged this week (type + HoursSpent)
    // and reconcile the accumulated history against the assumed config costs, so the
    // app self-verifies the unconfirmed scout/offer/visit costs from real play.
    const costResult = recordCostWeek(
      loadCostJournal(analysis.team),
      analysis.dynastyYear,
      analysis.week,
      collectActionObservations(provider),
    );
    saveCostJournal(analysis.team, costResult.journal);

    const hours = {
      ...advisedGm.plan.hours,
      allocations: advisedGm.plan.hours.allocations.map((a) => ({
        ...a,
        cumulativeHours: memResult.byName[a.name]?.cumulativeHours ?? a.allocated,
        influenceDelta: memResult.byName[a.name]?.influenceDelta ?? 0,
      })),
    };
    const gmPlan = { ...advisedGm.plan, hours, usingLlm: advisedGm.usingLlm };

    // The LLM states the Dynasty Points allocation in exact amounts (or the
    // deterministic call with no key). Numbers stay engine-owned.
    const bpAdvice = await applyBlueprintAdvice(analysis.blueprint, client);
    const blueprint = { ...analysis.blueprint, allocationCall: bpAdvice.allocationCall, allocationSource: bpAdvice.allocationSource };

    // Coach Point advisor: the user's head coach + talent-tree state + next-spend
    // recommendation, tuned to the current program's phase (they move teams a lot)
    // and steered into the roster's weakest position groups (worst score first).
    const weakest = [...analysis.groups].sort((a, b) => a.score - b.score).slice(0, 3).map((g) => g.group);
    const coachAdvice = analyzeCoach(provider, { program: analysis.team, phase: plan.nil.phase, focus: weakest });
    const coachVoice = await applyCoachAdvice(coachAdvice, plan.nil.phase, client);
    const coach = {
      present: coachAdvice.present, isUser: coachAdvice.isUser, name: coachAdvice.name,
      archetype: coachAdvice.archetype, specialty: coachAdvice.specialty, level: coachAdvice.level,
      prestige: coachAdvice.prestige, points: coachAdvice.points, newToProgram: coachAdvice.newToProgram,
      program: coachAdvice.program, unlockedTrees: coachAdvice.unlockedTrees, lockedTrees: coachAdvice.lockedTrees,
      totalPurchasable: coachAdvice.totalPurchasable, totalSpent: coachAdvice.totalSpent,
      activeTreeName: coachAdvice.activeTreeName ?? "", activeTierCost: coachAdvice.activeTierCost ?? 0,
      activeTreeFlat: coachAdvice.activeTreeFlat ?? false, focusBranches: coachAdvice.focusBranches ?? [],
      unlockName: coachAdvice.unlockName ?? "", unlockReq: coachAdvice.unlockReq ?? "",
      prose: coachVoice.prose, usingLlm: coachVoice.usingLlm,
    };

    // 4-year Need-Grid + Board Composition, both off the current roster (the
    // players grouped in the analysis). The Need-Grid routes each hole to a
    // channel; the board plan (bp, computed above) sizes the class + HS/portal split.
    const needGrid = buildNeedGrid(roster).map((g) => ({
      group: g.group,
      name: GROUP_NAMES[g.group],
      years: g.years,
      firstNeedYear: g.firstNeedYear,
      channelHint: g.channelHint,
    }));
    const boardPlan = {
      returners: bp.returners,
      openSpots: bp.openSpots,
      classSize: bp.classSize,
      boardTotal: bp.boardTotal,
      hsTotal: bp.hsTotal,
      portalTotal: bp.portalTotal,
      slots: bp.slots.map((s) => ({ group: s.group, name: GROUP_NAMES[s.group], channel: s.channel, count: s.count, needYear: s.needYear, reason: s.reason })),
    };

    return {
      team: analysis.team,
      season: analysis.season,
      stage: analysis.stage,
      week: analysis.week,
      rosterSize: analysis.rosterSize,
      usingLlm: briefs.some((b) => b.source === "llm"),
      briefing,
      groups,
      blueprint,
      recruiting,
      gmPlan,
      schedule: analyzeSchedule(provider),
      nation: analyzeNation(provider),
      summary: buildTeamSummary(analysis, board),
      coach,
      needGrid,
      boardPlan,
      costCalibration: costResult.reconciliation,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Roster analysis failed: ${message}`);
  }
}

/** Snapshot the current week, diff it against the last stored week, build the
 *  candidate signals, and let the LLM curate + voice them. Never throws — any
 *  failure degrades to a minimal deterministic briefing. */
async function buildBriefing(
  provider: RecordProvider,
  analysis: RosterAnalysis,
  board: RecruitingBoard,
  client: LlmClient | undefined,
): Promise<BriefingView> {
  try {
    const current = extractSnapshot(
      provider,
      {
        team: analysis.team,
        season: analysis.season,
        dynastyYear: analysis.dynastyYear,
        week: analysis.week,
        stage: analysis.stage,
        budgetRemaining: analysis.blueprint.remaining,
      },
      board,
    );

    // Load history, find the week to diff against, then persist this week. The
    // store is written to the app's userData only — never the game save.
    const history = loadHistory(analysis.team);
    const prior = findPrior(history, current);
    saveHistory(analysis.team, upsertSnapshot(history, current));

    const signals = buildSignals(current, prior, {
      groups: analysis.groups.map((g) => ({
        group: g.group,
        status: g.status,
        windows: { plusTwo: g.windows.plusTwo },
        graduating: g.graduating,
        count: g.count,
        bestReturner: g.bestReturner,
        subscores: { backupQuality: g.subscores.backupQuality },
      })),
      blueprint: {
        remaining: analysis.blueprint.remaining,
        topLineKey: analysis.blueprint.topLineKey,
        lines: analysis.blueprint.lines,
        note: analysis.blueprint.note,
      },
      stage: analysis.stage,
      hoursAssigned: board.hoursAssigned,
    });

    const composed = await composeBriefing(
      signals,
      {
        team: analysis.team,
        season: analysis.season,
        week: analysis.week,
        dynastyYear: analysis.dynastyYear,
        stage: analysis.stage,
        hasPrior: prior != null,
      },
      client,
    );

    return {
      header: composed.header,
      week: analysis.week,
      stage: analysis.stage,
      hasPrior: prior != null,
      priorLabel: prior ? prior.label : "",
      items: composed.items,
      usingLlm: composed.usingLlm,
    };
  } catch {
    return {
      header: `${analysis.team} — ${analysis.stage} Briefing`,
      week: analysis.week,
      stage: analysis.stage,
      hasPrior: false,
      priorLabel: "",
      items: [],
      usingLlm: false,
    };
  }
}

/** Default the save picker to the game's saves folder if we can find it. */
function defaultSavesDir(): string {
  const docs = app.getPath("documents");
  const saves = join(docs, "EA SPORTS College Football 27", "saves");
  return existsSync(saves) ? saves : docs;
}

// --- IPC handlers -----------------------------------------------------------
// Every privileged channel is registered here and mirrored by a typed method in
// electron/preload.ts. The renderer never touches ipcRenderer directly.

// Opens the OS file picker at the saves folder; resolves to the chosen save file
// path or null if cancelled. Dynasty saves are extensionless, so no filter.
ipcMain.handle("pickSave", async (): Promise<string | null> => {
  const result = await dialog.showOpenDialog({
    properties: ["openFile"],
    defaultPath: defaultSavesDir(),
    title: "Open a College Football 27 dynasty save",
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

// Parses a raw dynasty save file (read-only) and returns the analysis. Also
// records the path so the LAN companion server can serve this same save.
ipcMain.handle("analyzeSave", async (event, filePath: string, force?: boolean) => {
  currentSavePath = filePath;
  // Skip the whole pass (parse + engine + LLM) if we've already analyzed this exact
  // save file and it hasn't changed since — an instant re-open. `force` (the Refresh
  // button) bypasses the cache for a fresh pass.
  const keyPresent = !!resolveApiKey();
  if (!force) {
    const cached = loadCachedAnalysis(filePath, keyPresent);
    if (cached) {
      lastResult = cached; // keep the LAN companion in sync with what the desktop shows
      return cached;
    }
  }
  // Push the live stage back to the renderer that asked, so the loading UI shows
  // real progress. "reading" covers opening + preloading the save (the heavy read).
  const emit = (step: AnalyzeStepId): void => {
    event.sender.send("analyze:progress", step);
  };
  emit("reading");
  const result = await runAndCache(await franchiseSaveProvider(filePath), emit);
  saveCachedAnalysis(filePath, result, keyPresent);
  return result;
});

// LAN companion-server info for connecting a phone (URL + access code + QR).
ipcMain.handle("getLanInfo", async (): Promise<LanInfo> => {
  const devUrl = process.env["ELECTRON_RENDERER_URL"];
  const uiPort = devUrl ? Number(new URL(devUrl).port) || 5173 : LAN_API_PORT;
  const ip = lanServer?.ip ?? "127.0.0.1";
  const url = `http://${ip}:${uiPort}/?code=${ACCESS_CODE}`;
  const qr = await QRCode.toDataURL(url, { margin: 1, width: 220 }).catch(() => "");
  return { running: !!lanServer, code: ACCESS_CODE, ip, apiPort: LAN_API_PORT, uiPort, url, qr };
});

// Opens the OS directory picker; resolves to the chosen path or null if cancelled.
ipcMain.handle("pickFolder", async (): Promise<string | null> => {
  const result = await dialog.showOpenDialog({ properties: ["openDirectory"] });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

// Analyzes a save-export JSON folder (the alternative to a raw save file).
ipcMain.handle("analyze", (event, folder: string) => {
  const emit = (step: AnalyzeStepId): void => {
    event.sender.send("analyze:progress", step);
  };
  emit("reading");
  return runAndCache(jsonFolderProvider(folder), emit);
});

// --- OpenAI API key (for richer LLM scouting prose) ----------------------
// The renderer can query status, save, or clear the key, but never receives the
// key value itself — it is stored encrypted and used only in this process.
ipcMain.handle("getKeyStatus", () => keyStatus());
ipcMain.handle("setKey", (_event, key: string) => {
  storeApiKey(key);
  llmCache.clear(); // a new key must not serve responses cached under the old one
  return keyStatus();
});
ipcMain.handle("clearKey", () => {
  clearApiKey();
  llmCache.clear();
  return keyStatus();
});

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    show: false,
    webPreferences: {
      preload: join(__dirname, "../preload/index.cjs"),
      // Secure defaults: the renderer gets no direct Node access; all privileged
      // work crosses the typed contextBridge in preload.ts. sandbox stays on — the
      // preload only touches contextBridge + ipcRenderer, both available sandboxed.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Lock down navigation: the renderer is a fixed local app. Deny any attempt to
  // open a new window, and block top-level navigation away from the app (e.g. a
  // crafted URL in LLM-generated prose or a save-derived string). The dev server
  // URL is the only allowed origin, and only in development.
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event, url) => {
    const devUrl = process.env["ELECTRON_RENDERER_URL"];
    if (devUrl && url.startsWith(devUrl)) return;
    event.preventDefault();
  });

  mainWindow.on("ready-to-show", () => mainWindow.show());

  // In dev, electron-vite runs a Vite server and injects ELECTRON_RENDERER_URL.
  // In a packaged/preview build we load the compiled renderer from disk.
  const devServerUrl = process.env["ELECTRON_RENDERER_URL"];
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
  }
}

app.whenReady().then(() => {
  createWindow();

  // Start the LAN companion server (best-effort — a failure just means no phone
  // access; the desktop app is unaffected).
  startLanServer({ apiPort: LAN_API_PORT, code: ACCESS_CODE, analyze: lanAnalyze })
    .then((s) => {
      lanServer = s;
      console.log(`[LAN] phone access → http://${s.ip}:${LAN_API_PORT}  code ${s.code}`);
    })
    .catch((err) => console.error("LAN server failed to start:", err));

  // macOS: re-open a window when the dock icon is clicked and none are open.
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
