"use client";

export type FormalProfileChoice = "quick" | "standard" | "deep";
export type FormalSeverityPreference = "all" | "critical-high" | "critical-only";

type PreviewItem = {
  phase: string;
  agentId: string;
  localCli: string;
  requestedSelector: string;
  destination: string;
  payloadBytes: number;
  envelopeSha256: string;
};

export type FormalEgressPreview = {
  schema: "panely/formal-egress-preview@1";
  sessionId: string;
  previews: PreviewItem[];
  estimate?: {
    status?: string;
    estimatedUsd?: number | null;
    durationSeconds?: { low: number; high: number } | null;
    caveats?: string[];
  };
};

const PROFILES: Array<{ id: FormalProfileChoice; label: string; detail: string }> = [
  { id: "quick", label: "Quick", detail: "Two same-seat rounds, without adaptive convergence." },
  { id: "standard", label: "Standard", detail: "Rubric scoring with an adaptive final round when signals move." },
  { id: "deep", label: "Deep", detail: "Three full-quality rounds with rubric and evidence receipts." },
];

export default function DecisionQualitySetup({
  profile,
  rubric,
  severity,
  preview,
  consentAccepted,
  onProfileChange,
  onRubricChange,
  onSeverityChange,
  onConsentChange,
}: {
  profile: FormalProfileChoice;
  rubric: boolean;
  severity: FormalSeverityPreference;
  preview: FormalEgressPreview | null;
  consentAccepted: boolean;
  onProfileChange: (profile: FormalProfileChoice) => void;
  onRubricChange: (enabled: boolean) => void;
  onSeverityChange: (severity: FormalSeverityPreference) => void;
  onConsentChange: (accepted: boolean) => void;
}) {
  const defaultRubric = profile !== "quick";
  const custom = rubric !== defaultRubric;
  const totalBytes = preview?.previews.reduce((sum, item) => sum + item.payloadBytes, 0) ?? 0;

  return (
    <section className="decision-quality" aria-labelledby="decision-quality-title">
      <div className="quality-heading">
        <div>
          <span className="quality-kicker">Decision quality</span>
          <h4 id="decision-quality-title">Formal review depth</h4>
        </div>
        {custom && <span className="custom-badge">Custom</span>}
      </div>

      <fieldset>
        <legend>Review profile</legend>
        <div className="profile-grid">
          {PROFILES.map((item) => (
            <label key={item.id} className={profile === item.id ? "selected" : ""}>
              <input
                type="radio"
                name="formal-profile"
                value={item.id}
                checked={profile === item.id}
                onChange={() => onProfileChange(item.id)}
              />
              <strong>{item.label}</strong>
              <span>{item.detail}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="rubric-toggle">
        <input type="checkbox" checked={rubric} onChange={(event) => onRubricChange(event.target.checked)} />
        <span><strong>Rubric and scorecard</strong><small>Compare the same criteria across seats and rounds. Missing cells remain visibly partial.</small></span>
      </label>

      <label className="severity-field">
        <span>Initial finding view</span>
        <select value={severity} onChange={(event) => onSeverityChange(event.target.value as FormalSeverityPreference)}>
          <option value="all">All findings</option>
          <option value="critical-high">Critical and high</option>
          <option value="critical-only">Critical only</option>
        </select>
        <small>This is only a display preference. It never changes prompts, evidence, or canonical artifacts.</small>
      </label>

      {preview && (
        <div className="egress-preview" role="status" aria-live="polite">
          <strong>Exact provider preview ready</strong>
          <p>{preview.previews.length} initial CLI calls · {totalBytes.toLocaleString()} UTF-8 bytes. Each hash binds the final Panely spawn envelope after prompt composition.</p>
          <ul>
            {preview.previews.map((item) => (
              <li key={item.envelopeSha256}>
                <span>{item.phase} · {item.agentId} → {item.localCli} {item.requestedSelector}</span>
                <code title={item.envelopeSha256}>{item.envelopeSha256.slice(0, 12)}…</code>
              </li>
            ))}
          </ul>
          {preview.estimate && (
            <p className="estimate">
              Estimate: {preview.estimate.durationSeconds
                ? `${Math.ceil(preview.estimate.durationSeconds.low / 60)}–${Math.ceil(preview.estimate.durationSeconds.high / 60)} min`
                : "duration unknown"}
              {preview.estimate.estimatedUsd == null ? " · subscription CLI cost not itemized" : ` · about $${preview.estimate.estimatedUsd.toFixed(2)}`}
            </p>
          )}
          <label className="consent">
            <input type="checkbox" checked={consentAccepted} onChange={(event) => onConsentChange(event.target.checked)} />
            I reviewed these named destinations and exact envelope hashes. Start only if they still match.
          </label>
        </div>
      )}

      <style jsx>{`
        .decision-quality { border: 1px solid rgba(116, 198, 255, .22); border-radius: 14px; padding: 16px; background: rgba(37, 89, 125, .12); display: grid; gap: 14px; }
        .quality-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
        .quality-kicker { color: #68d7ff; font-size: 11px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; }
        h4 { margin: 3px 0 0; font-size: 16px; }
        .custom-badge { border: 1px solid rgba(104, 215, 255, .45); border-radius: 999px; padding: 3px 8px; color: #9be5ff; font-size: 11px; }
        fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
        legend, .severity-field > span { margin-bottom: 8px; font-size: 12px; font-weight: 700; }
        .profile-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
        .profile-grid label { border: 1px solid rgba(255,255,255,.1); border-radius: 10px; padding: 10px; cursor: pointer; display: grid; gap: 4px; }
        .profile-grid label.selected { border-color: #52c8f5; background: rgba(82, 200, 245, .1); }
        .profile-grid input { position: absolute; opacity: 0; pointer-events: none; }
        .profile-grid label:focus-within { outline: 2px solid #78dcff; outline-offset: 2px; }
        .profile-grid strong { font-size: 13px; }
        .profile-grid span, small { color: var(--text-muted, #9ba8b5); font-size: 11px; line-height: 1.4; }
        .rubric-toggle, .consent { display: flex; align-items: flex-start; gap: 9px; }
        .rubric-toggle span { display: grid; gap: 2px; }
        .severity-field { display: grid; }
        select { width: 100%; }
        .egress-preview { border: 1px solid rgba(246, 190, 80, .4); border-radius: 10px; padding: 12px; background: rgba(246, 190, 80, .07); }
        .egress-preview p { margin: 5px 0 8px; font-size: 12px; line-height: 1.5; }
        ul { list-style: none; padding: 0; margin: 8px 0; display: grid; gap: 5px; }
        li { display: flex; justify-content: space-between; gap: 10px; font-size: 11px; }
        code { color: #9be5ff; }
        .estimate { color: #dceaf2; }
        .consent { margin-top: 10px; font-size: 12px; font-weight: 700; }
        @media (max-width: 640px) { .profile-grid { grid-template-columns: 1fr; } li { align-items: flex-start; flex-direction: column; } }
        @media (prefers-reduced-motion: reduce) { * { scroll-behavior: auto !important; } }
      `}</style>
    </section>
  );
}
