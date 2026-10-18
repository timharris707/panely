"use client";

import Link from "next/link";
import { Archive, CheckCircle2, FileDown, FileText, Loader2, Play } from "lucide-react";
import type { AdvisorySession } from "@/types/advisory";
import { formatDate } from "./constants";

export type FormalArtifactManifestItem = {
  id: string;
  label: string;
  kind: string;
  relativePath: string;
  exists: boolean;
  required: boolean;
  canonical: boolean;
};

export type FormalArtifactManifest = {
  status: "completed-valid" | "completed-invalid" | "incomplete" | "unavailable";
  sourcePacketHash?: string;
  items: FormalArtifactManifestItem[];
};

interface CompletedSessionActionsProps {
  session: AdvisorySession;
  manifest: FormalArtifactManifest | null;
  continuing: boolean;
  exportingPDF: boolean;
  archiving: boolean;
  onContinue: () => void;
  onExportMarkdown: () => void;
  onExportBrief: () => void;
  onOpenArtifact: (artifactId: string, download?: boolean) => void;
  onExportPDF: () => void;
  onArchive: () => void;
}

const ACTION_ARTIFACT_IDS = new Set([
  "final-consensus-html",
  "verdict",
  "run-metadata",
  "source-packet",
  "handoff-data",
]);

function artifactStatus(manifest: FormalArtifactManifest | null) {
  if (manifest?.status === "completed-valid") return { label: "Formal artifacts ready", color: "#4ade80" };
  if (manifest?.status === "completed-invalid") return { label: "Invalid formal artifacts", color: "#facc15" };
  if (manifest?.status === "incomplete") return { label: "Formal artifacts incomplete", color: "#a78bfa" };
  return { label: "Formal artifacts unavailable", color: "#a78bfa" };
}

function artifactLabel(item: FormalArtifactManifestItem) {
  if (item.id === "final-consensus-html") return "View Handoff";
  if (item.id === "verdict") return item.canonical ? "Export Verdict" : "Export Invalid Verdict";
  if (item.id === "run-metadata") return "Export Metadata";
  if (item.id === "source-packet") return "Export Source";
  return "Export Handoff Data";
}

const buttonStyle = {
  padding: "6px 12px",
  borderRadius: "6px",
  cursor: "pointer",
  fontSize: "11px",
  display: "flex",
  alignItems: "center",
  gap: "5px",
} as const;

export default function CompletedSessionActions({
  session,
  manifest,
  continuing,
  exportingPDF,
  archiving,
  onContinue,
  onExportMarkdown,
  onExportBrief,
  onOpenArtifact,
  onExportPDF,
  onArchive,
}: CompletedSessionActionsProps) {
  const status = artifactStatus(manifest);
  const actions = manifest?.items.filter((item) => ACTION_ARTIFACT_IDS.has(item.id)) ?? [];

  return (
    <div style={{ padding: "14px 24px", borderTop: "2px solid rgba(74,222,128,0.4)", backgroundColor: "rgba(74,222,128,0.05)", display: "flex", alignItems: "center", gap: "10px", flexShrink: 0, flexWrap: "wrap" }}>
      <CheckCircle2 size={18} color="#4ade80" />
      <div style={{ flex: 1, minWidth: "200px" }}>
        <div style={{ fontSize: "13px", fontWeight: 700, color: "#4ade80" }}>
          Session Complete — {session.title || session.topic.slice(0, 60)}
        </div>
        <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
          {session.completedAt ? formatDate(session.completedAt) : ""}
          {session.outcome ? ` · ${session.outcome.replace(/-/g, " ")}` : ""}
        </div>
      </div>
      <button onClick={onContinue} disabled={continuing} title="Reopen session for additional rounds"
        style={{ ...buttonStyle, border: "1px solid rgba(139,92,246,0.5)", backgroundColor: continuing ? "rgba(139,92,246,0.2)" : "rgba(139,92,246,0.12)", color: "#a78bfa", cursor: continuing ? "not-allowed" : "pointer", fontWeight: 700, opacity: continuing ? 0.6 : 1, fontFamily: "var(--font-heading)" }}>
        {continuing ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
        Continue Discussion
      </button>
      <button onClick={onExportMarkdown} title="Export as Markdown file"
        style={{ ...buttonStyle, border: "1px solid rgba(96,165,250,0.4)", backgroundColor: "rgba(96,165,250,0.1)", color: "#60a5fa", fontWeight: 600 }}>
        <FileDown size={12} /> Export MD
      </button>
      <button onClick={onExportBrief} title="Export board brief with transcript"
        style={{ ...buttonStyle, border: "1px solid rgba(74,222,128,0.4)", backgroundColor: "rgba(74,222,128,0.1)", color: "#4ade80", fontWeight: 700 }}>
        <FileText size={12} /> Brief MD
      </button>
      <Link href={`/brief/${session.id}`} target="_blank" title="Open board brief"
        style={{ ...buttonStyle, border: "1px solid rgba(74,222,128,0.4)", backgroundColor: "rgba(74,222,128,0.08)", color: "#4ade80", fontWeight: 700, textDecoration: "none" }}>
        <FileText size={12} /> Open Brief
      </Link>
      {session.mode === "formal-board" && manifest && (
        <div style={{ flexBasis: "100%", marginTop: "4px", padding: "10px", borderRadius: "8px", border: "1px solid rgba(167,139,250,0.24)", backgroundColor: "rgba(167,139,250,0.06)", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <div style={{ minWidth: "190px", flex: "1 1 220px" }}>
            <div style={{ color: status.color, fontSize: "11px", fontWeight: 800, letterSpacing: "0.3px", textTransform: "uppercase" }}>{status.label}</div>
            <div style={{ color: "var(--text-muted)", fontSize: "10px", marginTop: "2px" }}>
              {manifest.sourcePacketHash ? `source ${manifest.sourcePacketHash.slice(0, 12)}` : "source pending"}
            </div>
          </div>
          {actions.map((item) => {
            const label = artifactLabel(item);
            const download = item.id !== "final-consensus-html";
            return (
              <button key={item.id} onClick={() => onOpenArtifact(item.id, download)} disabled={!item.exists}
                title={item.exists ? `${label}: ${item.relativePath}` : `Missing: ${item.relativePath}`}
                style={{ ...buttonStyle, padding: "6px 10px", border: "1px solid rgba(167,139,250,0.36)", backgroundColor: item.exists ? "rgba(167,139,250,0.1)" : "rgba(255,255,255,0.04)", color: item.exists ? "#c4b5fd" : "var(--text-muted)", cursor: item.exists ? "pointer" : "not-allowed", fontSize: "10px", fontWeight: 700, opacity: item.exists ? 1 : 0.56 }}>
                {download ? <FileDown size={11} /> : <FileText size={11} />}
                {label}
              </button>
            );
          })}
        </div>
      )}
      <button onClick={onExportPDF} disabled={exportingPDF} title="Open printable artifact"
        style={{ ...buttonStyle, border: "1px solid rgba(139,92,246,0.4)", backgroundColor: exportingPDF ? "rgba(139,92,246,0.2)" : "rgba(139,92,246,0.08)", color: "#a78bfa", cursor: exportingPDF ? "not-allowed" : "pointer", fontWeight: 600, opacity: exportingPDF ? 0.6 : 1 }}>
        {exportingPDF ? <Loader2 size={12} className="animate-spin" /> : <FileDown size={12} />}
        {exportingPDF ? "Opening..." : "Print / PDF"}
      </button>
      <button onClick={onArchive} disabled={archiving} title="Archive session to workspace memory"
        style={{ ...buttonStyle, border: "1px solid rgba(74,222,128,0.3)", backgroundColor: "rgba(74,222,128,0.08)", color: "#4ade80", cursor: archiving ? "not-allowed" : "pointer", fontWeight: 600, opacity: archiving ? 0.6 : 1 }}>
        {archiving ? <Loader2 size={12} className="animate-spin" /> : <Archive size={12} />}
        {archiving ? "Archiving..." : "Archive"}
      </button>
    </div>
  );
}
