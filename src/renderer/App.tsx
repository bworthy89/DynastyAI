import { useState } from "react";

/**
 * Placeholder shell for the DynastyAI desktop app.
 * No real functionality yet — the button just exercises the preload IPC bridge
 * so we can confirm main <-> renderer messaging works end to end.
 */
export function App() {
  const [reply, setReply] = useState("");

  async function handlePing(): Promise<void> {
    const result = await window.api.ping();
    setReply(result);
  }

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: "2rem", lineHeight: 1.5 }}>
      <h1>DynastyAI</h1>
      <p>Electron + Vite + React scaffold. Roster intelligence wiring comes later.</p>
      <button type="button" onClick={handlePing}>
        Ping main process
      </button>
      {reply ? <p>Main process replied: {reply}</p> : null}
    </main>
  );
}
