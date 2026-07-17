import { useState } from "react";

/**
 * Placeholder shell for the DynastyAI desktop app.
 * The real Program Almanac screens land in the next task; for now this button
 * just exercises the preload IPC bridge end to end (pick a folder → analyze →
 * log the result) so we can confirm main <-> renderer wiring works.
 */
export function App() {
  const [status, setStatus] = useState("");

  async function handleAnalyze(): Promise<void> {
    const folder = await window.api.pickFolder();
    if (!folder) {
      setStatus("Folder selection cancelled.");
      return;
    }
    setStatus(`Analyzing ${folder}…`);
    try {
      const result = await window.api.analyze(folder);
      // eslint-disable-next-line no-console
      console.log("AnalyzeResult", result);
      setStatus(`${result.team} · ${result.season} · ${result.groups.length} groups (see console).`);
    } catch (err) {
      setStatus(`Analyze failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: "2rem", lineHeight: 1.5 }}>
      <h1>DynastyAI</h1>
      <p>Electron + Vite + React scaffold. Program Almanac screens come next.</p>
      <button type="button" onClick={handleAnalyze}>
        Pick save folder &amp; analyze
      </button>
      {status ? <p>{status}</p> : null}
    </main>
  );
}
