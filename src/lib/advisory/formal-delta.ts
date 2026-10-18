import { createHash } from "node:crypto";

export interface FormalDeltaFinding {
  id: string;
  severity: "critical" | "high" | "medium" | "low" | "info";
  title: string;
  body: string;
}

export interface FormalFindingDelta {
  cleared: FormalDeltaFinding[];
  stillOpen: Array<{ before: FormalDeltaFinding; after: FormalDeltaFinding; changed: boolean }>;
  newFindings: FormalDeltaFinding[];
}

export interface FormalRevisionLineage {
  revisionId: string;
  parentLineageHash: string | null;
  contentHash: string;
  lineageHash: string;
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, item]) => item !== undefined)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, canonicalize(item)]),
    );
  }
  return value;
}

export function hashFormalValue(value: unknown) {
  return createHash("sha256").update(JSON.stringify(canonicalize(value)), "utf8").digest("hex");
}

function cloneFinding(finding: FormalDeltaFinding): FormalDeltaFinding {
  return Object.freeze({ ...finding });
}

function indexFindings(findings: readonly FormalDeltaFinding[]) {
  const result = new Map<string, FormalDeltaFinding>();
  for (const finding of findings) {
    if (!finding.id.trim()) throw new Error("finding IDs must be non-empty");
    if (result.has(finding.id)) throw new Error(`duplicate finding ID ${finding.id}`);
    result.set(finding.id, finding);
  }
  return result;
}

/** Computes a stable ID-based delta; output order never depends on input order. */
export function computeFormalFindingDelta(
  parent: readonly FormalDeltaFinding[],
  child: readonly FormalDeltaFinding[],
): FormalFindingDelta {
  const before = indexFindings(parent);
  const after = indexFindings(child);
  const ids = [...new Set([...before.keys(), ...after.keys()])].sort();
  const cleared: FormalDeltaFinding[] = [];
  const stillOpen: FormalFindingDelta["stillOpen"] = [];
  const newFindings: FormalDeltaFinding[] = [];

  for (const id of ids) {
    const previous = before.get(id);
    const current = after.get(id);
    if (previous && !current) cleared.push(cloneFinding(previous));
    else if (!previous && current) newFindings.push(cloneFinding(current));
    else if (previous && current) {
      const previousClone = cloneFinding(previous);
      const currentClone = cloneFinding(current);
      stillOpen.push(Object.freeze({
        before: previousClone,
        after: currentClone,
        changed: hashFormalValue(previousClone) !== hashFormalValue(currentClone),
      }));
    }
  }
  return Object.freeze({
    cleared: Object.freeze(cleared) as unknown as FormalDeltaFinding[],
    stillOpen: Object.freeze(stillOpen) as unknown as FormalFindingDelta["stillOpen"],
    newFindings: Object.freeze(newFindings) as unknown as FormalDeltaFinding[],
  });
}

export function mintFormalRevisionLineage(input: {
  revisionId: string;
  content: unknown;
  parent?: FormalRevisionLineage | null;
}): FormalRevisionLineage {
  if (!input.revisionId.trim()) throw new Error("revisionId must be non-empty");
  const parentLineageHash = input.parent?.lineageHash ?? null;
  const contentHash = hashFormalValue(input.content);
  const lineageHash = hashFormalValue({
    revisionId: input.revisionId.trim(),
    parentLineageHash,
    contentHash,
  });
  return Object.freeze({ revisionId: input.revisionId.trim(), parentLineageHash, contentHash, lineageHash });
}

export function verifyFormalRevisionLineage(
  lineage: FormalRevisionLineage,
  content: unknown,
  parent?: FormalRevisionLineage | null,
) {
  const expected = mintFormalRevisionLineage({ revisionId: lineage.revisionId, content, parent });
  return expected.contentHash === lineage.contentHash
    && expected.parentLineageHash === lineage.parentLineageHash
    && expected.lineageHash === lineage.lineageHash;
}

