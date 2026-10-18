"use client";

import { AlertCircle, FileText, Loader2, RefreshCw } from "lucide-react";

export type ProjectContextPreview = {
  projectLabel: string;
  rootName: string;
  selectedFiles: Array<{
    path: string;
    size: number;
    score: number;
    reasons: string[];
    truncated: boolean;
    includedChars: number;
  }>;
  candidateFileCount: number;
  scannedDirCount: number;
  skippedFileCount: number;
  skippedDirCount: number;
  warnings: Array<{ code: string; message: string; path?: string }>;
  referenceContext: string;
  referenceContextChars: number;
  budgetChars: number;
  truncated: boolean;
};

interface LocalProjectSetupProps {
  projectPath: string;
  context: ProjectContextPreview | null;
  error: string;
  scanning: boolean;
  onPathChange: (path: string) => void;
  onClear: () => void;
  onScan: () => void;
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 102.4) / 10} KB`;
  return `${Math.round(size / 104857.6) / 10} MB`;
}

export default function LocalProjectSetup({
  projectPath,
  context,
  error,
  scanning,
  onPathChange,
  onClear,
  onScan,
}: LocalProjectSetupProps) {
  return (
    <div className="field local-project-box">
      <div className="local-project-header">
        <div>
          <label htmlFor="projectPath">Local project</label>
          <span>Scan happens on this machine. Advisor planning and session launch can send the selected packet through local CLIs after disclosure.</span>
        </div>
        {context && (
          <button type="button" className="mini-button" onClick={onClear}>Clear</button>
        )}
      </div>
      <div className="project-scan-row">
        <input
          id="projectPath"
          value={projectPath}
          onChange={(event) => onPathChange(event.target.value)}
          placeholder="/path/to/project"
        />
        <button type="button" className="secondary-button compact" onClick={onScan} disabled={scanning || !projectPath.trim()}>
          {scanning ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
          Scan
        </button>
      </div>
      {error && (
        <div className="project-error" role="alert">
          <AlertCircle size={14} />
          {error}
        </div>
      )}
      {context && (
        <div className="project-summary">
          <div className="project-summary-main">
            <strong>{context.projectLabel}</strong>
            <span>
              {context.selectedFiles.length} selected · {context.candidateFileCount} candidates · {context.referenceContextChars.toLocaleString()} chars
            </span>
          </div>
          <div className="project-file-list">
            {context.selectedFiles.slice(0, 8).map((file) => (
              <div className="project-file" key={file.path} title={file.reasons.join("; ")}>
                <FileText size={13} />
                <span>{file.path}</span>
                <small>{formatBytes(file.size)}{file.truncated ? " · truncated" : ""}</small>
              </div>
            ))}
            {context.selectedFiles.length > 8 && (
              <div className="project-file muted">+{context.selectedFiles.length - 8} more selected files</div>
            )}
          </div>
          {context.warnings.length > 0 && (
            <div className="project-warnings">
              {context.warnings.slice(0, 4).map((warning, index) => (
                <div key={`${warning.code}-${warning.path || index}`}>
                  <AlertCircle size={12} />
                  <span>{warning.path ? `${warning.path}: ` : ""}{warning.message}</span>
                </div>
              ))}
              {context.warnings.length > 4 && <small>+{context.warnings.length - 4} more warnings</small>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
