import { hashFormalValue } from "./formal-delta.ts";

export type FormalChangeKind = "prose" | "code";

export interface FormalChangeInput {
  kind: FormalChangeKind;
  target: string;
  before: string;
  after: string;
  findingIds?: readonly string[];
  unresolvedConflictIds?: readonly string[];
}

export interface FormalChangeRecord {
  id: string;
  kind: FormalChangeKind;
  target: string;
  beforeHash: string;
  afterHash: string;
  findingIds: string[];
  unresolvedConflictIds: string[];
}

export type FormalChangeMapResult =
  | { ok: true; changes: FormalChangeRecord[] }
  | { ok: false; errors: string[] };

function uniqueSorted(values: readonly string[] | undefined) {
  return [...new Set((values ?? []).map((value) => value.trim()).filter(Boolean))].sort();
}

/** Change IDs are position-derived by the conductor, never accepted from model output. */
export function buildFormalChangeMap(input: {
  edits: readonly FormalChangeInput[];
  knownFindingIds: readonly string[];
  knownUnresolvedConflictIds: readonly string[];
}): FormalChangeMapResult {
  const errors: string[] = [];
  const findings = new Set(input.knownFindingIds);
  const conflicts = new Set(input.knownUnresolvedConflictIds);
  const changes = input.edits.map((edit, index): FormalChangeRecord => {
    const where = `edits[${index}]`;
    const findingIds = uniqueSorted(edit.findingIds);
    const unresolvedConflictIds = uniqueSorted(edit.unresolvedConflictIds);
    if (!edit.target.trim()) errors.push(`${where}.target must be non-empty`);
    if (edit.before === edit.after) errors.push(`${where} must change its target`);
    if (findingIds.length + unresolvedConflictIds.length === 0) {
      errors.push(`${where} must map to at least one finding or unresolved conflict`);
    }
    for (const id of findingIds) if (!findings.has(id)) errors.push(`${where} references unknown finding ${id}`);
    for (const id of unresolvedConflictIds) if (!conflicts.has(id)) errors.push(`${where} references unknown unresolved conflict ${id}`);
    return Object.freeze({
      id: `change-${String(index + 1).padStart(4, "0")}`,
      kind: edit.kind,
      target: edit.target.trim(),
      beforeHash: hashFormalValue(edit.before),
      afterHash: hashFormalValue(edit.after),
      findingIds,
      unresolvedConflictIds,
    });
  });
  return errors.length
    ? { ok: false, errors }
    : { ok: true, changes: Object.freeze(changes) as unknown as FormalChangeRecord[] };
}

