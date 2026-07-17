import { app, BrowserWindow, ipcMain, dialog } from "electron";
import { join } from "node:path";
import { analyzeRoster } from "../src/analytics/engine.js";
import { buildFacts } from "../src/ai/facts.js";
import { BriefingService } from "../src/ai/service.js";
import { ClaudeProseProvider } from "../src/ai/claude.js";
import { GROUP_NAMES } from "../src/analytics/config.js";
import type { AnalyzeResult, GroupView } from "./api-types.js";

// --- Engine bridge ----------------------------------------------------------
// Runs the pure-TS roster engine + AI briefing layer in the (Node-capable) main
// process and flattens the result into the fixed AnalyzeResult wire contract the
// renderer consumes. The engine reads the save-export folder from disk via fs,
// which is only available here — never in the sandboxed renderer.
async function analyze(folder: string): Promise<AnalyzeResult> {
  try {
    const analysis = analyzeRoster(folder);
    const facts = buildFacts(analysis);

    // With an API key present, render prose through Claude; otherwise the
    // service is fully deterministic. Guardrails + per-group fallback live
    // inside BriefingService, so a bad LLM response never poisons the output.
    const service = process.env["ANTHROPIC_API_KEY"]
      ? new BriefingService(new ClaudeProseProvider())
      : new BriefingService();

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

    return {
      team: analysis.team,
      season: analysis.season,
      stage: analysis.stage,
      rosterSize: analysis.rosterSize,
      usingLlm: briefs.some((b) => b.source === "llm"),
      groups,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Roster analysis failed: ${message}`);
  }
}

// --- IPC handlers -----------------------------------------------------------
// Every privileged channel is registered here and mirrored by a typed method in
// electron/preload.ts. The renderer never touches ipcRenderer directly.

// Opens the OS directory picker; resolves to the chosen path or null if cancelled.
ipcMain.handle("pickFolder", async (): Promise<string | null> => {
  const result = await dialog.showOpenDialog({ properties: ["openDirectory"] });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

// Analyzes a save-export folder and returns the flattened AnalyzeResult.
ipcMain.handle("analyze", (_event, folder: string) => analyze(folder));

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
