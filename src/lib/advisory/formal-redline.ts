import { normalizeFormalSourceText } from "./formal-evidence.ts";

export type FormalRedlineTokenKind = "context" | "removed" | "added";

export interface FormalRedlineToken {
  kind: FormalRedlineTokenKind;
  text: string;
  oldLine: number | null;
  newLine: number | null;
}

export interface FormalProseRedline {
  kind: "prose-line-redline";
  tokens: FormalRedlineToken[];
}

export interface FormalCodePatchArtifact {
  kind: "code-unified-patch";
  patch: string;
  autoApply: false;
}

function lines(value: string) {
  const normalized = normalizeFormalSourceText(value);
  return normalized === "" ? [] : normalized.split("\n");
}

export function buildFormalProseRedline(beforeText: string, afterText: string): FormalProseRedline {
  const before = lines(beforeText);
  const after = lines(afterText);
  const lengths = Array.from({ length: before.length + 1 }, () => Array<number>(after.length + 1).fill(0));
  for (let left = before.length - 1; left >= 0; left -= 1) {
    for (let right = after.length - 1; right >= 0; right -= 1) {
      lengths[left][right] = before[left] === after[right]
        ? lengths[left + 1][right + 1] + 1
        : Math.max(lengths[left + 1][right], lengths[left][right + 1]);
    }
  }
  const tokens: FormalRedlineToken[] = [];
  let left = 0;
  let right = 0;
  while (left < before.length || right < after.length) {
    if (left < before.length && right < after.length && before[left] === after[right]) {
      tokens.push({ kind: "context", text: before[left], oldLine: left + 1, newLine: right + 1 });
      left += 1;
      right += 1;
    } else if (right < after.length && (left === before.length || lengths[left][right + 1] > lengths[left + 1][right])) {
      tokens.push({ kind: "added", text: after[right], oldLine: null, newLine: right + 1 });
      right += 1;
    } else {
      tokens.push({ kind: "removed", text: before[left], oldLine: left + 1, newLine: null });
      left += 1;
    }
  }
  return Object.freeze({ kind: "prose-line-redline", tokens: Object.freeze(tokens) as unknown as FormalRedlineToken[] });
}

export function buildFormalCodePatch(input: { before: string; after: string; oldPath: string; newPath?: string }): FormalCodePatchArtifact {
  const oldPath = input.oldPath.trim();
  const newPath = (input.newPath ?? input.oldPath).trim();
  if (!oldPath || !newPath) throw new Error("patch paths must be non-empty");
  const tokens = buildFormalProseRedline(input.before, input.after).tokens;
  const body = tokens.map((token) => `${token.kind === "added" ? "+" : token.kind === "removed" ? "-" : " "}${token.text}`);
  const oldCount = lines(input.before).length;
  const newCount = lines(input.after).length;
  const patch = [
    `--- a/${oldPath}`,
    `+++ b/${newPath}`,
    `@@ -1,${oldCount} +1,${newCount} @@`,
    ...body,
    "",
  ].join("\n");
  return Object.freeze({ kind: "code-unified-patch", patch, autoApply: false as const });
}

