import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";

// Program Almanac design system: tokens first (custom properties), then the
// locally bundled @font-face rules, then base/reset styles that consume them.
import "./styles/tokens.css";
import "./styles/fonts.css";
import "./styles/base.css";
import "./styles/screens.css";

const container = document.getElementById("root");
if (!container) {
  throw new Error('Renderer bootstrap failed: #root element not found in index.html');
}

createRoot(container).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
