"use client";

export default function LaunchWizardStyles() {
  return (
    <style jsx global>{`
      .launch-backdrop {
        position: fixed;
        inset: 0;
        z-index: 200;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        background: rgba(0, 0, 0, 0.7);
      }
      
      .launch-modal {
        width: min(1180px, calc(100vw - 48px));
        max-height: min(920px, calc(100vh - 48px));
        display: flex;
        flex-direction: column;
        overflow: hidden;
        border: 1px solid var(--border);
        border-radius: 12px;
        background: var(--surface);
        box-shadow: 0 24px 80px rgba(0, 0, 0, 0.45);
      }
      
      .launch-header,
      .launch-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding: 22px 24px;
        border-bottom: 1px solid var(--border);
      }
      
      .launch-footer {
        border-top: 1px solid var(--border);
        border-bottom: none;
      }
      
      .launch-header h2,
      .plan-toolbar h3 {
        margin: 0;
        color: var(--text-primary);
        font-family: var(--font-heading);
        letter-spacing: 0;
      }
      
      .launch-header h2 {
        font-size: 24px;
      }
      
      .launch-header p {
        margin: 6px 0 0;
        color: var(--text-secondary);
        font-size: 14px;
      }
      
      .eyebrow {
        margin-bottom: 4px;
        color: var(--accent);
        font: 700 11px var(--font-mono);
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }
      
      .launch-grid {
        display: grid;
        grid-template-columns: minmax(330px, 0.9fr) minmax(480px, 1.1fr);
        min-height: 0;
        overflow: auto;
      }
      
      .setup-column,
      .plan-column {
        min-width: 0;
        padding: 24px;
      }
      
      .setup-column {
        border-right: 1px solid var(--border);
      }
      
      .field {
        margin-bottom: 18px;
      }
      
      .topic-dropzone {
        border: 1px dashed transparent;
        border-radius: 10px;
        padding: 2px;
        transition: border-color 0.15s ease, background-color 0.15s ease;
      }
      
      .topic-dropzone.dragging {
        border-color: var(--accent);
        background: rgba(99, 102, 241, 0.08);
      }
      
      label {
        display: block;
        margin-bottom: 8px;
        color: var(--text-primary);
        font-size: 13px;
        font-weight: 700;
      }
      
      textarea,
      input,
      select {
        width: 100%;
        box-sizing: border-box;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: var(--surface-elevated);
        color: var(--text-primary);
        font: 500 13px var(--font-body);
        outline: none;
      }
      
      textarea {
        resize: vertical;
        min-height: 96px;
        padding: 12px;
        line-height: 1.5;
      }
      
      select {
        min-height: 42px;
        padding: 0 12px;
      }
      
      textarea:focus,
      input:focus,
      select:focus {
        border-color: var(--accent);
        box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.16);
      }
      
      .field-note {
        margin-top: 6px;
        color: var(--text-muted);
        font-size: 11px;
        text-align: right;
      }
      
      .topic-actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-top: 8px;
        color: var(--text-muted);
        font-size: 11px;
      }
      
      .topic-actions input {
        display: none;
      }
      
      .attach-button {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin: 0;
        border: 1px solid var(--border);
        border-radius: 8px;
        padding: 7px 10px;
        color: var(--text-secondary);
        font-size: 12px;
        cursor: pointer;
      }
      
      .attach-button:hover {
        border-color: var(--accent);
        color: var(--text-primary);
      }
      
      .drop-hint {
        display: flex;
        align-items: center;
        gap: 7px;
        margin-top: 10px;
        border: 1px dashed var(--border);
        border-radius: 8px;
        padding: 10px 12px;
        color: var(--text-muted);
        font-size: 12px;
      }
      
      .attached-files {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin-top: 10px;
      }
      
      .attached-file {
        display: grid;
        grid-template-columns: 16px minmax(0, 1fr) auto 28px;
        align-items: center;
        gap: 8px;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: rgba(255, 255, 255, 0.03);
        padding: 8px 10px;
        color: var(--text-secondary);
        font-size: 12px;
      }
      
      .attached-file span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      
      .attached-file small {
        color: var(--text-muted);
        font-size: 11px;
      }
      
      .attached-file button {
        display: grid;
        place-items: center;
        width: 26px;
        height: 26px;
        border: none;
        border-radius: 7px;
        background: transparent;
        color: var(--text-muted);
        cursor: pointer;
      }
      
      .attached-file button:hover {
        background: rgba(255, 255, 255, 0.06);
        color: var(--text-primary);
      }
      
      .local-project-box {
        border: 1px solid var(--border);
        border-radius: 10px;
        background: rgba(255, 255, 255, 0.025);
        padding: 14px;
      }
      
      .local-project-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
        margin-bottom: 12px;
      }
      
      .local-project-header label {
        margin-bottom: 4px;
      }
      
      .local-project-header span {
        display: block;
        color: var(--text-muted);
        font-size: 12px;
        line-height: 1.45;
      }
      
      .project-scan-row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 10px;
      }
      
      .project-scan-row input {
        min-height: 40px;
        padding: 0 12px;
      }
      
      .secondary-button.compact {
        min-width: 92px;
        min-height: 40px;
      }
      
      .mini-button {
        flex: 0 0 auto;
        min-height: 30px;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: transparent;
        color: var(--text-secondary);
        padding: 0 10px;
        font: 800 11px var(--font-body);
        cursor: pointer;
      }
      
      .mini-button:hover {
        border-color: var(--accent);
        color: var(--text-primary);
      }
      
      .project-error {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        margin-top: 10px;
        border: 1px solid rgba(239, 68, 68, 0.32);
        border-radius: 8px;
        background: rgba(239, 68, 68, 0.08);
        color: #f87171;
        padding: 10px;
        font-size: 12px;
        line-height: 1.4;
      }
      
      .project-error svg,
      .project-warnings svg {
        flex: 0 0 auto;
        margin-top: 1px;
      }
      
      .project-summary {
        margin-top: 12px;
        border: 1px solid rgba(34, 197, 94, 0.26);
        border-radius: 8px;
        background: rgba(34, 197, 94, 0.06);
        padding: 12px;
      }
      
      .project-summary-main {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 10px;
      }
      
      .project-summary-main strong {
        min-width: 0;
        overflow: hidden;
        color: var(--text-primary);
        font-size: 13px;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      
      .project-summary-main span {
        flex: 0 0 auto;
        color: var(--text-muted);
        font-size: 11px;
      }
      
      .project-file-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      
      .project-file {
        display: grid;
        grid-template-columns: 16px minmax(0, 1fr) auto;
        align-items: center;
        gap: 8px;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 7px;
        background: rgba(0, 0, 0, 0.18);
        padding: 7px 8px;
        color: var(--text-secondary);
        font-size: 12px;
      }
      
      .project-file.muted {
        display: block;
        color: var(--text-muted);
        text-align: center;
      }
      
      .project-file span {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      
      .project-file small {
        color: var(--text-muted);
        font-size: 10px;
        white-space: nowrap;
      }
      
      .project-warnings {
        display: flex;
        flex-direction: column;
        gap: 5px;
        margin-top: 10px;
        color: #fbbf24;
        font-size: 11px;
        line-height: 1.35;
      }
      
      .project-warnings div {
        display: flex;
        gap: 6px;
      }
      
      .project-warnings small {
        color: var(--text-muted);
      }
      
      .intent-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: var(--surface-elevated);
        padding: 13px 14px;
      }
      
      .intent-card strong,
      .intent-card span {
        display: block;
      }
      
      .intent-card strong {
        color: var(--text-primary);
        font-size: 13px;
      }
      
      .intent-card span {
        margin-top: 3px;
        color: var(--text-muted);
        font-size: 12px;
        line-height: 1.4;
      }
      
      .intent-card svg {
        flex: 0 0 auto;
        color: var(--accent);
      }
      
      .provider-disclosure {
        margin-bottom: 20px;
        border: 1px solid rgba(245, 158, 11, 0.35);
        border-radius: 8px;
        background: rgba(245, 158, 11, 0.08);
        padding: 14px;
      }
      
      .provider-disclosure > div {
        display: flex;
        align-items: center;
        gap: 8px;
        color: #fbbf24;
        font-size: 13px;
      }
      
      .provider-disclosure p {
        margin: 8px 0 0;
        color: var(--text-secondary);
        font-size: 12px;
        line-height: 1.5;
      }
      
      .provider-disclosure label {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 12px;
        color: var(--text-primary);
        font-size: 12px;
        font-weight: 800;
      }
      
      .generate-plan-button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        width: 100%;
        min-height: 44px;
        margin-bottom: 20px;
        border: none;
        border-radius: 8px;
        background: var(--accent);
        color: white;
        font: 800 13px var(--font-body);
        cursor: pointer;
      }
      
      .generate-plan-button:disabled {
        cursor: not-allowed;
        opacity: 0.55;
      }
      
      .segmented {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 8px;
      }
      
      .mode-options {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
      }
      
      .mode-options button {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;
        min-height: 74px;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: var(--surface-elevated);
        color: var(--text-secondary);
        padding: 12px;
        text-align: left;
        cursor: pointer;
      }
      
      .mode-options button.selected {
        border-color: var(--accent);
        background: var(--accent-soft);
      }
      
      .mode-options strong {
        color: var(--text-primary);
        font-size: 12px;
      }
      
      .mode-options span {
        color: var(--text-muted);
        font-size: 11px;
        line-height: 1.35;
      }
      
      .segmented-compact {
        grid-template-columns: repeat(5, minmax(0, 1fr));
      }
      
      .segmented button,
      .secondary-button,
      .ghost-button,
      .primary-button,
      .icon-button {
        min-height: 38px;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: transparent;
        color: var(--text-secondary);
        font: 700 12px var(--font-body);
        cursor: pointer;
      }
      
      .segmented button {
        padding: 0 10px;
        white-space: normal;
      }
      
      .segmented button.selected {
        border-color: var(--accent);
        background: var(--accent-soft);
        color: var(--accent);
      }
      
      .control-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 14px;
      }
      
      .plan-toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 16px;
      }
      
      .plan-empty {
        display: flex;
        min-height: 420px;
        align-items: center;
        justify-content: center;
        flex-direction: column;
        border: 1px dashed var(--border);
        border-radius: 10px;
        background: rgba(255, 255, 255, 0.02);
        padding: 28px;
        text-align: center;
      }
      
      .plan-empty svg {
        color: var(--accent);
        margin-bottom: 12px;
      }
      
      .plan-empty h3 {
        margin: 0;
        color: var(--text-primary);
        font: 800 17px var(--font-heading);
      }
      
      .plan-empty p {
        max-width: 460px;
        margin: 10px 0 0;
        color: var(--text-muted);
        font-size: 13px;
        line-height: 1.55;
      }
      
      .summary-strip,
      .local-status,
      .error-box {
        display: flex;
        align-items: center;
        gap: 12px;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: var(--surface-elevated);
        padding: 14px;
      }
      
      .summary-strip {
        margin-bottom: 12px;
      }
      
      .summary-icon,
      .agent-initial {
        display: grid;
        place-items: center;
        flex: 0 0 auto;
        border-radius: 999px;
        border: 1px solid var(--accent);
        color: var(--accent);
        background: var(--accent-soft);
      }
      
      .summary-icon {
        width: 38px;
        height: 38px;
      }
      
      .summary-strip strong {
        display: block;
        color: var(--text-primary);
        font-size: 15px;
      }
      
      .summary-strip span,
      .local-status {
        color: var(--text-secondary);
        font-size: 12px;
      }
      
      .local-status {
        margin-bottom: 16px;
        min-height: 42px;
        padding: 10px 12px;
        color: var(--text-muted);
      }
      
      .local-status svg {
        color: #22c55e;
      }
      
      .availability-note {
        margin: -6px 0 16px;
        border: 1px solid rgba(34, 197, 94, 0.25);
        border-radius: 8px;
        background: rgba(34, 197, 94, 0.07);
        color: var(--text-secondary);
        padding: 10px 12px;
        font-size: 12px;
        line-height: 1.45;
      }
      
      .availability-note.warning {
        border-color: rgba(245, 158, 11, 0.28);
        background: rgba(245, 158, 11, 0.08);
        color: #fbbf24;
      }
      
      .lens-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      
      .lens-row {
        display: grid;
        grid-template-columns: 44px minmax(0, 1fr) 190px 40px;
        align-items: center;
        gap: 12px;
        min-height: 94px;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: rgba(255, 255, 255, 0.02);
        padding: 14px;
      }
      
      .agent-initial {
        width: 38px;
        height: 38px;
        font-weight: 800;
      }
      
      .lens-copy {
        min-width: 0;
      }
      
      .lens-title {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 8px;
        margin-bottom: 5px;
      }
      
      .lens-title strong {
        color: var(--text-primary);
        font-size: 14px;
      }
      
      .lens-title span,
      .lens-copy p,
      .lens-controls span,
      .lens-copy small {
        color: var(--text-muted);
        font-size: 12px;
      }
      
      .lens-copy p {
        margin: 0;
        line-height: 1.45;
      }
      
      .lens-copy small {
        display: block;
        margin-top: 7px;
        text-transform: capitalize;
      }
      
      .lens-controls {
        min-width: 0;
      }
      
      .lens-controls select {
        min-height: 36px;
        margin-bottom: 6px;
        font-size: 12px;
      }
      
      .add-lens {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 10px;
        margin-top: 14px;
      }
      
      .secondary-button,
      .ghost-button,
      .primary-button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding: 0 14px;
      }
      
      .secondary-button:hover,
      .ghost-button:hover,
      .icon-button:hover {
        border-color: var(--accent);
        color: var(--text-primary);
      }
      
      .secondary-button:disabled,
      .icon-button:disabled,
      .primary-button:disabled {
        cursor: not-allowed;
        opacity: 0.55;
      }
      
      .primary-button {
        min-width: 150px;
        border: none;
        background: var(--accent);
        color: white;
        font-size: 13px;
      }
      
      .ghost-button {
        min-width: 92px;
      }
      
      .icon-button {
        display: grid;
        place-items: center;
        width: 38px;
        height: 38px;
        padding: 0;
      }
      
      .icon-button.subtle {
        width: 36px;
        height: 36px;
      }
      
      .error-box {
        margin-top: 14px;
        border-color: rgba(239, 68, 68, 0.35);
        background: rgba(239, 68, 68, 0.08);
        color: #f87171;
        font-size: 13px;
      }
      
      .spin {
        animation: spin 0.9s linear infinite;
      }
      
      @keyframes spin {
        to {
          transform: rotate(360deg);
        }
      }
      
      @media (max-width: 920px) {
        .launch-backdrop {
          padding: 12px;
        }
      
        .launch-modal {
          width: calc(100vw - 24px);
          max-height: calc(100vh - 24px);
        }
      
        .launch-grid {
          grid-template-columns: 1fr;
        }
      
        .setup-column {
          border-right: none;
          border-bottom: 1px solid var(--border);
        }
      
        .lens-row {
          grid-template-columns: 40px minmax(0, 1fr);
        }
      
        .lens-controls {
          grid-column: 2;
        }
      
        .lens-row .icon-button {
          grid-column: 2;
          justify-self: end;
        }
      }
      
      @media (max-width: 620px) {
        .launch-header,
        .launch-footer,
        .setup-column,
        .plan-column {
          padding: 16px;
        }
      
        .segmented,
        .segmented-compact,
        .control-grid,
        .project-scan-row,
        .add-lens {
          grid-template-columns: 1fr;
        }
      
        .project-summary-main {
          flex-direction: column;
          gap: 4px;
        }
      
        .project-summary-main span {
          flex: 0 1 auto;
        }
      
        .secondary-button.compact {
          width: 100%;
        }
      
        .launch-footer {
          align-items: stretch;
          flex-direction: column-reverse;
        }
      
        .primary-button,
        .ghost-button {
          width: 100%;
        }
      }
    `}</style>
  );
}
