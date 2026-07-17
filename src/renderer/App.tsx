import { useState } from "react";
import type { AnalyzeResult } from "../../electron/api-types";
import { FolderSelect } from "./screens/FolderSelect";
import { AnalyzedView } from "./screens/AnalyzedView";

/**
 * DynastyAI app shell — a tiny state machine (no router, no store needed): the
 * folder-select cover, then the analyzed view (Ledger + Blueprint tabs) once a
 * save has been analyzed. State carries the AnalyzeResult and its source path.
 */
type View = { view: "select" } | { view: "analyzed"; data: AnalyzeResult; folder: string };

export function App(): React.JSX.Element {
  const [state, setState] = useState<View>({ view: "select" });

  if (state.view === "analyzed") {
    return (
      <AnalyzedView
        // Remount per save so the entry fade-ins replay on a fresh load.
        key={state.folder}
        data={state.data}
        onReopen={() => setState({ view: "select" })}
      />
    );
  }

  return <FolderSelect onLoaded={(data, folder) => setState({ view: "analyzed", data, folder })} />;
}
