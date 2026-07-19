import { useId, useState } from "react";
import type { GroupView, PlayerView, NeedGridGroupView } from "../../../electron/api-types";
import { StatusBand } from "../components/StatusBand";
import { HealthRail } from "../components/HealthRail";
import { StatusGlyph } from "../components/StatusGlyph";
import { asStatus, statusColor, STATUS_RANK } from "../components/status";

// --- Honest tags -------------------------------------------------------------
// Every tag is derived only from numbers the engine already computed — no
// invented ratings, ranks, or years. Trajectory uses the 4-year Need-Grid (the
// year a group first falls short + its recruiting channel), falling back to the
// engine's 2-year windows if the grid isn't present yet.
interface Tag {
  label: string;
  drop?: boolean;
}

function deriveTags(g: GroupView, ng?: NeedGridGroupView): Tag[] {
  const tags: Tag[] = [{ label: `${g.status} now` }];

  // Prefer the 4-year Need-Grid: name the year the group first falls short and
  // the channel that hole routes to. Falls back to the engine's windows if the
  // grid isn't present yet (e.g. a result loaded before this build).
  if (ng && ng.firstNeedYear) {
    const yr = ng.years.find((y) => y.year === ng.firstNeedYear);
    tags.push({ label: yr?.status === "Critical" ? `Cliff by Yr ${ng.firstNeedYear}` : `Thins by Yr ${ng.firstNeedYear}`, drop: true });
    if (ng.channelHint) tags.push({ label: ng.channelHint === "portal" ? "Portal now" : "HS to develop" });
    return tags.slice(0, 4);
  }

  const now = asStatus(g.windows.now);
  const worst = Math.min(STATUS_RANK[now], STATUS_RANK[asStatus(g.windows.next)], STATUS_RANK[asStatus(g.windows.plusTwo)]);
  if (worst < STATUS_RANK[now]) {
    tags.push({ label: worst <= STATUS_RANK.Critical ? "Cliff ahead" : "Thins ahead", drop: true });
  } else if (worst >= STATUS_RANK.Good) {
    tags.push({ label: "Stable" });
  }
  if (worst < STATUS_RANK.Good) {
    const need = worst <= STATUS_RANK.Critical ? 3 : worst <= STATUS_RANK.Thin ? 2 : 1;
    tags.push({ label: `Sign ${need}` });
  }
  return tags.slice(0, 4);
}

// --- Detail helpers ----------------------------------------------------------
const SUBSCORES = [
  { key: "starterQuality", label: "Starter", weight: "35%" },
  { key: "depth", label: "Depth", weight: "30%" },
  { key: "backupQuality", label: "Backup", weight: "20%" },
  { key: "future", label: "Future", weight: "15%" },
] as const;

const CLASS_ORDER = ["Freshman", "Sophomore", "Junior", "Senior"] as const;
const CLASS_ABBR: Record<string, string> = {
  Freshman: "FR",
  Sophomore: "SO",
  Junior: "JR",
  Senior: "SR",
};
const devLabel = (d: string): string =>
  d === "College_Star" ? "Star" : d === "College_Impact" ? "Impact" : "—";

function classDistribution(players: PlayerView[]): { year: string; abbr: string; n: number }[] {
  return CLASS_ORDER.map((year) => ({
    year,
    abbr: CLASS_ABBR[year],
    n: players.filter((p) => p.schoolYear === year).length,
  })).filter((c) => c.n > 0);
}

export function LedgerEntry({
  group,
  needGrid,
  rank,
  index,
}: {
  group: GroupView;
  needGrid?: NeedGridGroupView;
  rank: number;
  index: number;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const detailId = useId();

  const status = asStatus(group.status);
  const tags = deriveTags(group, needGrid);
  const roster = [...group.players].sort((a, b) => b.overall - a.overall);
  const dist = classDistribution(group.players);

  const windows: { s: string; when: string; label: string }[] = [
    { s: group.windows.now, when: "This season", label: "now" },
    { s: group.windows.next, when: "+1 year", label: "+1" },
    { s: group.windows.plusTwo, when: "+2 years", label: "+2" },
  ];

  // Trajectory arc: the 4-year Need-Grid when present, else the engine's 2-year
  // windows (so an unrefreshed result still renders).
  const arcCells = needGrid?.years?.length
    ? needGrid.years.map((y) => ({ s: y.status, when: `Year ${y.year}` }))
    : windows.map((w) => ({ s: w.s, when: w.when }));

  return (
    <div className="entry-wrap" style={{ animationDelay: `${index * 55}ms` }}>
      <div className="entry">
        <div className="pos">
          <span className="rank">{String(rank).padStart(2, "0")}</span>
          <div>
            <h2>{group.name}</h2>
            <div className="meta">
              {group.count} scholarship · top {group.topOverall} OVR
            </div>
            <button
              type="button"
              className="disclose-btn"
              aria-expanded={open}
              aria-controls={detailId}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? "Hide depth chart" : "Depth chart"}
              <span className={`disclose${open ? " is-open" : ""}`} aria-hidden="true">›</span>
            </button>
          </div>
        </div>

        <div className="assess">
          <p className="lead">{group.prose}</p>
          <div className="tags">
            {tags.map((t) => (
              <span key={t.label} className={`tag${t.drop ? " drop" : ""}`}>
                {t.label}
              </span>
            ))}
          </div>
        </div>

        <div className="verdict">
          <div className="score" style={{ color: statusColor(status) }}>
            {group.score}
          </div>
          <StatusBand status={status} />
          <HealthRail score={group.score} status={status} />
          <div className="arc" aria-label={needGrid ? "Four-year outlook, returning players only" : "Outlook, returning players only"}>
            <span className="arc-end">now</span>
            {arcCells.map((c, i) => (
              <span className="arc-cell" key={i}>
                <StatusGlyph status={asStatus(c.s)} when={c.when} />
                {i < arcCells.length - 1 ? <span className="arc-sep" aria-hidden="true">›</span> : null}
              </span>
            ))}
            <span className="arc-end">{needGrid ? "+4yr" : "+2yr"}</span>
          </div>
        </div>
      </div>

      {open ? (
        <div className="detail" id={detailId} role="region" aria-label={`${group.name} detail`}>
          <div className="detail-grid">
            <section className="subscores">
              <div className="detail-h">Health breakdown</div>
              {SUBSCORES.map((s) => {
                const value = Math.round(group.subscores[s.key]);
                return (
                  <div className="sub" key={s.key}>
                    <div className="sub-top">
                      <span className="sub-label">
                        {s.label} <span className="sub-weight">{s.weight}</span>
                      </span>
                      <span className="sub-val">{value}</span>
                    </div>
                    <div className="sub-rail">
                      <i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
                    </div>
                  </div>
                );
              })}
            </section>

            <section className="roster">
              <div className="detail-h">
                Roster
                <span className="dist">
                  {dist.map((c) => (
                    <span className="chip" key={c.year} title={`${c.year}: ${c.n}`}>
                      {c.abbr} {c.n}
                    </span>
                  ))}
                </span>
              </div>
              <table className="players">
                <thead>
                  <tr>
                    <th scope="col" className="c-name">Player</th>
                    <th scope="col" className="c-pos">Pos</th>
                    <th scope="col" className="c-ovr">OVR</th>
                    <th scope="col" className="c-yr">Class</th>
                    <th scope="col" className="c-dev">Dev</th>
                  </tr>
                </thead>
                <tbody>
                  {roster.map((p, i) => (
                    <tr key={`${p.firstName}-${p.lastName}-${p.position}-${i}`}>
                      <td className="c-name">
                        {p.firstName} {p.lastName}
                        {p.redshirt === "Previous" ? (
                          <span className="rs" title="Redshirt used">RS</span>
                        ) : null}
                      </td>
                      <td className="c-pos">{p.position}</td>
                      <td className="c-ovr">{p.overall}</td>
                      <td className="c-yr" title={p.schoolYear}>{CLASS_ABBR[p.schoolYear] ?? p.schoolYear}</td>
                      <td className={`c-dev${p.dev !== "Normal" ? " has-dev" : ""}`}>{devLabel(p.dev)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
