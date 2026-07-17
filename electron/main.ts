import { app, BrowserWindow, ipcMain } from "electron";
import { join } from "node:path";

// --- IPC handlers -----------------------------------------------------------
// Minimal bridge probe: the renderer calls window.api.ping() and the main
// process answers "pong". This proves the contextBridge + IPC wiring works.
// Real engine channels (analyzeRoster, briefings, ...) get registered here later.
ipcMain.handle("ping", () => "pong");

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
