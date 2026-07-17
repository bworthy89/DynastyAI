// A single colored arc glyph (▲ / ● / ▼) marking a group's health in one
// projection year. Color encodes the band but is always paired with an
// aria-label carrying the year and the status word, so the meaning survives
// without color (see tokens.css DATAVIZ RULE).

import type { GroupStatus } from "../../../electron/api-types";
import { statusColor, statusGlyph } from "./status";

export function StatusGlyph({ status, when }: { status: GroupStatus; when: string }): React.JSX.Element {
  return (
    <b className="arc-glyph" style={{ background: statusColor(status) }} aria-label={`${when}: ${status}`}>
      <span aria-hidden="true">{statusGlyph(status)}</span>
    </b>
  );
}
