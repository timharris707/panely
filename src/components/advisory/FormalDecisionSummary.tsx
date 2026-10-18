"use client";

import { useState } from "react";
import type { AdvisorySession, FormalBoardStateV2, FormalBoardTypedFindingV2 } from "@/types/advisory";

type Panel = "verdict" | "scorecard" | "changes" | "evidence";
type SeverityView = "all" | "critical-high" | "critical-only";

const PANELS: Array<{ id: Panel; label: string }> = [
  { id: "verdict", label: "Verdict" },
  { id: "scorecard", label: "Scorecard" },
  { id: "changes", label: "Changes" },
  { id: "evidence", label: "Evidence" },
];

function visibleFinding(finding: FormalBoardTypedFindingV2, view: SeverityView) {
  if (view === "critical-only") return finding.severity === "critical";
  if (view === "critical-high") return finding.severity === "critical" || finding.severity === "high";
  return true;
}

export default function FormalDecisionSummary({ session }: { session: AdvisorySession }) {
  const formal = session.formalBoard?.protocol === "advisory-board/formal@2"
    ? session.formalBoard as FormalBoardStateV2
    : null;
  const initialSeverity = ((session as AdvisorySession & { formalSeverityPreference?: SeverityView }).formalSeverityPreference) ?? "all";
  const [panel, setPanel] = useState<Panel>("verdict");
  const [severity, setSeverity] = useState<SeverityView>(initialSeverity);
  const findings = formal?.verdict?.findings ?? [];
  const shown = findings.filter((finding) => visibleFinding(finding, severity));
  const hiddenCount = findings.length - shown.length;

  if (!formal) return null;

  return (
    <section className="formal-summary" aria-labelledby="formal-summary-title">
      <div className="summary-heading">
        <div>
          <span>Formal Board · v2</span>
          <h3 id="formal-summary-title">Decision quality record</h3>
        </div>
        <div className="quality-signals" aria-label="Decision quality signals">
          <span>Profile: {formal.profile.profile}</span>
          <span>Echo: {formal.echo?.band ?? "not computed"}</span>
          <span>Rubric: {formal.rubricRequested ? (formal.rubric ? "ready" : "unavailable") : "off"}</span>
        </div>
      </div>

      <div className="tabs" role="tablist" aria-label="Decision record panels">
        {PANELS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={panel === item.id}
            aria-controls={`formal-panel-${item.id}`}
            id={`formal-tab-${item.id}`}
            tabIndex={panel === item.id ? 0 : -1}
            onClick={() => setPanel(item.id)}
            onKeyDown={(event) => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              event.preventDefault();
              const index = PANELS.findIndex((candidate) => candidate.id === panel);
              const direction = event.key === "ArrowRight" ? 1 : -1;
              const next = PANELS[(index + direction + PANELS.length) % PANELS.length];
              setPanel(next.id);
              document.getElementById(`formal-tab-${next.id}`)?.focus();
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`formal-panel-${panel}`} aria-labelledby={`formal-tab-${panel}`} tabIndex={0}>
        {panel === "verdict" && (
          <div className="verdict-panel">
            <div className={`verdict verdict-${formal.verdict?.verdict ?? "unknown"}`}>
              <strong>{formal.verdict?.verdict ?? "No canonical verdict"}</strong>
              <span>{formal.verdict?.confidence ? `${formal.verdict.confidence} confidence` : "confidence unavailable"}</span>
            </div>
            <p>{formal.verdict?.summary ?? "The run did not produce a valid v2 verdict."}</p>
            <label className="severity-filter">
              <span>Show findings</span>
              <select value={severity} onChange={(event) => setSeverity(event.target.value as SeverityView)}>
                <option value="all">All severities</option>
                <option value="critical-high">Critical and high</option>
                <option value="critical-only">Critical only</option>
              </select>
            </label>
            <div className="hidden-count" aria-live="polite">{hiddenCount ? `${hiddenCount} finding${hiddenCount === 1 ? "" : "s"} hidden by this view.` : "No findings hidden."}</div>
            {shown.length ? shown.map((finding) => (
              <article key={finding.id} className="finding">
                <div><span className={`severity severity-${finding.severity}`}>{finding.severity}</span><code>{finding.id}</code></div>
                <h4>{finding.title}</h4>
                <p>{finding.body}</p>
                <small>{finding.evidenceReceiptIds.length} evidence receipt{finding.evidenceReceiptIds.length === 1 ? "" : "s"}</small>
              </article>
            )) : <p className="empty">No findings are visible at this severity setting.</p>}
          </div>
        )}

        {panel === "scorecard" && (formal.scorecard ? (
          <div className="table-wrap">
            <table>
              <caption>Seat and round score totals. Partial totals are labelled and are not compared across rounds.</caption>
              <thead><tr><th scope="col">Seat</th><th scope="col">Round</th><th scope="col">Score</th><th scope="col">Coverage</th><th scope="col">Status</th></tr></thead>
              <tbody>{formal.scorecard.totals.map((total) => (
                <tr key={`${total.seat}-${total.round}`}><th scope="row">{total.seat}</th><td>{total.round}</td><td>{total.weightedTotal ?? "—"}</td><td>{total.coverageWeight}%</td><td>{total.completeness}</td></tr>
              ))}</tbody>
            </table>
            {formal.scorecard.contradictions.length > 0 && <p className="notice">{formal.scorecard.contradictions.length} verdict/score contradiction{formal.scorecard.contradictions.length === 1 ? "" : "s"} retained for review.</p>}
          </div>
        ) : <p className="empty">Scorecard not computed for this run.</p>)}

        {panel === "changes" && <p className="empty">No revision or fixed-copy change map has been created yet. Canonical verdicts remain immutable.</p>}

        {panel === "evidence" && (
          <div>
            <p className="notice">Evidence receipts report verified, refuted, unverified, or not-verifiable. Model claims do not begin as verified.</p>
            {formal.verdict?.findings?.length ? (
              <ul className="evidence-list">{formal.verdict.findings.map((finding) => <li key={finding.id}><strong>{finding.id}</strong><span>{finding.evidenceReceiptIds.length ? `${finding.evidenceReceiptIds.length} linked receipt(s)` : "No linked receipts — unverified"}</span></li>)}</ul>
            ) : <p className="empty">No typed evidence findings are available.</p>}
          </div>
        )}
      </div>

      <style jsx>{`
        .formal-summary { margin: 12px 24px 0; border: 1px solid rgba(120, 210, 255, .22); border-radius: 14px; background: rgba(23, 55, 77, .2); overflow: hidden; flex-shrink: 0; }
        .summary-heading { display: flex; justify-content: space-between; gap: 14px; padding: 14px 16px; flex-wrap: wrap; }
        .summary-heading > div:first-child > span { color: #68d7ff; font-size: 10px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; }
        h3 { margin: 3px 0 0; font-size: 16px; } h4 { margin: 7px 0 4px; font-size: 13px; }
        .quality-signals { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
        .quality-signals span { border: 1px solid rgba(255,255,255,.1); border-radius: 999px; padding: 4px 8px; color: var(--text-muted); font-size: 10px; text-transform: capitalize; }
        .tabs { display: flex; padding: 0 16px; border-bottom: 1px solid rgba(255,255,255,.08); overflow-x: auto; }
        .tabs button { border: 0; border-bottom: 2px solid transparent; background: transparent; color: var(--text-muted); padding: 9px 12px; cursor: pointer; }
        .tabs button[aria-selected="true"] { color: #8ddfff; border-bottom-color: #68d7ff; }
        [role="tabpanel"] { padding: 14px 16px; max-height: 330px; overflow: auto; }
        [role="tabpanel"]:focus { outline: 2px solid #68d7ff; outline-offset: -2px; }
        .verdict { display: flex; align-items: baseline; gap: 8px; text-transform: capitalize; } .verdict strong { font-size: 20px; } .verdict span { color: var(--text-muted); font-size: 11px; }
        .verdict-ship strong { color: #4ade80; } .verdict-caution strong { color: #facc15; } .verdict-block strong { color: #fb7185; }
        p { font-size: 12px; line-height: 1.55; } .severity-filter { display: flex; align-items: center; gap: 8px; font-size: 11px; font-weight: 700; } .severity-filter select { max-width: 190px; }
        .hidden-count { margin: 8px 0; color: var(--text-muted); font-size: 10px; }
        .finding { border-top: 1px solid rgba(255,255,255,.08); padding: 10px 0; } .finding > div { display: flex; gap: 7px; align-items: center; } .finding p { margin: 0 0 4px; } .finding small { color: var(--text-muted); }
        .severity { font-size: 9px; font-weight: 900; text-transform: uppercase; } .severity-critical, .severity-high { color: #fb7185; } .severity-medium { color: #facc15; } .severity-low, .severity-info { color: #93c5fd; }
        code { color: var(--text-muted); font-size: 10px; } .table-wrap { overflow-x: auto; } table { width: 100%; border-collapse: collapse; font-size: 11px; } caption { text-align: left; color: var(--text-muted); padding-bottom: 8px; } th, td { border-bottom: 1px solid rgba(255,255,255,.08); padding: 7px; text-align: left; } th { color: #dceaf2; }
        .notice { border-left: 3px solid #68d7ff; padding-left: 9px; color: #c9d8e0; } .empty { color: var(--text-muted); }
        .evidence-list { list-style: none; padding: 0; display: grid; gap: 7px; } .evidence-list li { display: flex; justify-content: space-between; gap: 10px; border-bottom: 1px solid rgba(255,255,255,.08); padding-bottom: 7px; font-size: 11px; }
        @media (max-width: 640px) { .formal-summary { margin-inline: 10px; } .summary-heading { flex-direction: column; } [role="tabpanel"] { max-height: 45vh; } }
      `}</style>
    </section>
  );
}
