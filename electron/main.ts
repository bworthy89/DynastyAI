import { app, BrowserWindow, ipcMain, dialog } from "electron";
import { existsSync } from "node:fs";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { analyzeFromProvider } from "../src/analytics/engine.js";
import { analyzeRecruiting } from "../src/analytics/recruiting.js";
import { jsonFolderProvider, type RecordProvider } from "../src/parser/source.js";
import { franchiseSaveProvider } from "../src/parser/franchise-source.js";
import { buildFacts } from "../src/ai/facts.js";
import { BriefingService } from "../src/ai/service.js";
import { ClaudeProseProvider } from "../src/ai/claude.js";
import { applyRecruitingAdvice } from "../src/ai/recruiting-advisor.js";
import { GROUP_NAMES } from "../src/analytics/config.js";
import { storeApiKey, clearApiKey, resolveApiKey, keyStatus } from "./api-key.js";
import type { AnalyzeResult, GroupView } from "./api-types.js";

// --- Engine bridge ----------------------------------------------------------
// Runs the pure-TS roster engine + AI briefing layer in the (Node-capable) main
// process and flattens the result into the fixed AnalyzeResult wire contract the
// renderer consumes. Both a raw save file and an exported JSON folder feed the
// same engine via a RecordProvider — file I/O is only available here, never in
// the sandboxed renderer.
async function analyzeWith(provider: RecordProvider): Promise<AnalyzeResult> {
  try {
    const analysis = analyzeFromProvider(provider);
    const facts = buildFacts(analysis);

    // One Claude client (if a key is available, saved in-app or via env), reused
    // for both the ledger prose and the recruiting advice. Guardrails + fallback
    // live in each layer, so a bad key or LLM response never poisons the output.
    const apiKey = resolveApiKey();
    const client = apiKey ? new Anthropic({ apiKey }) : undefined;
    const service = client ? new BriefingService(new ClaudeProseProvider(client)) : new BriefingService();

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

    // Recruiting is best-effort: a failure or missing recruit tables yields an
    // empty board. With a key, Claude makes the recommendation call + writes the
    // why per recruit (guardrailed, falling back to the engine's deterministic call).
    let recruiting;
    try {
      const board = analyzeRecruiting(provider, analysis.groups);
      const advised = await applyRecruitingAdvice(board.recruits, analysis.groups, client);
      recruiting = {
        onBoard: board.onBoard,
        hoursTotal: board.hoursTotal,
        hoursAssigned: board.hoursAssigned,
        recruits: advised.recruits,
        usingLlm: advised.usingLlm,
      };
    } catch {
      recruiting = { onBoard: 0, hoursTotal: 0, hoursAssigned: 0, recruits: [], usingLlm: false };
    }

    return {
      team: analysis.team,
      season: analysis.season,
      stage: analysis.stage,
      rosterSize: analysis.rosterSize,
      usingLlm: briefs.some((b) => b.source === "llm"),
      groups,
      blueprint: analysis.blueprint,
      recruiting,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Roster analysis failed: ${message}`);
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

// Parses a raw dynasty save file (read-only) and returns the analysis.
ipcMain.handle("analyzeSave", async (_event, filePath: string) =>
  analyzeWith(await franchiseSaveProvider(filePath)),
);

// Opens the OS directory picker; resolves to the chosen path or null if cancelled.
ipcMain.handle("pickFolder", async (): Promise<string | null> => {
  const result = await dialog.showOpenDialog({ properties: ["openDirectory"] });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

// Analyzes a save-export JSON folder (the alternative to a raw save file).
ipcMain.handle("analyze", (_event, folder: string) => analyzeWith(jsonFolderProvider(folder)));

// --- Anthropic API key (for richer LLM scouting prose) ----------------------
// The renderer can query status, save, or clear the key, but never receives the
// key value itself — it is stored encrypted and used only in this process.
ipcMain.handle("getKeyStatus", () => keyStatus());
ipcMain.handle("setKey", (_event, key: string) => {
  storeApiKey(key);
  return keyStatus();
});
ipcMain.handle("clearKey", () => {
  clearApiKey();
  return keyStatus();
});

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    show: false,
    webPreferences: {
      preload: join(__dirname, "../preload/index.mjs"),
      // Secure defaults: the renderer gets no direct Node access; all
      // privileged work crosses the typed contextBridge in preload.ts.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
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

  // macOS: re-open a window when the dock icon is clicked and none are open.
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
