// CFB 27 saves run on EA's Madden franchise engine, so the season-stage enum
// carries NFL-era names — the regular season is literally "NFLSeason", and
// SeasonInfo still has fields like NflseasonWeekCount / BaseSuperBowlNumber.
// Map the raw stage to a college-football label for display. Kept compatible
// with classifyStage (regular season still contains "season").

const STAGE_LABELS: Record<string, string> = {
  preseason: "Preseason",
  season: "Regular Season",
  regularseason: "Regular Season",
  offseason: "Offseason",
  postseason: "Postseason",
  bowlseason: "Bowl Season",
  playoff: "Playoffs",
  playoffs: "Playoffs",
  nationalchampionship: "National Championship",
  offseasonrecap: "End of Season",
  endofseason: "End of Season",
};

/** Turn the save's raw CurrentStage (a Madden-lineage enum) into a college label. */
export function formatStage(raw: string): string {
  const stripped = String(raw ?? "").replace(/nfl/gi, "").trim();
  const key = stripped.toLowerCase().replace(/[^a-z]/g, "");
  if (STAGE_LABELS[key]) return STAGE_LABELS[key];
  // Unknown stage: split camelCase / underscores and title-case what's left.
  return stripped
    .replace(/[_]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .trim();
}
