export type FormalVerdictToken = "ship" | "caution" | "block";
export type FormalConfidenceToken = "low" | "medium" | "high";
export type FormalBasisToken = "independent" | "evidence" | "deference";

export interface FormalSignals {
  verdict: FormalVerdictToken | null;
  confidence: FormalConfidenceToken | null;
  basis: FormalBasisToken | null;
  scores: Record<string, number>;
  rubricNote: string | null;
  citations: string[];
}

const VERDICTS = ["ship", "caution", "block"] as const;
const CONFIDENCE = ["low", "medium", "high"] as const;
const BASES = ["independent", "evidence", "deference"] as const;
const FIRST_ASCII_WORD = /[A-Za-z]+/;

function isQuotedMachineLine(line: string, labelOffset: number) {
  const leading = line.slice(0, line.length - line.trimStart().length);
  return (
    leading.includes("\t") ||
    leading.length >= 4 ||
    line.trimStart().startsWith(">") ||
    line.slice(0, labelOffset).includes("`")
  );
}

function parseVocabularyToken<T extends string>(
  text: string | null | undefined,
  label: string,
  vocabulary: readonly T[]
): T | null {
  const linePattern = new RegExp(`\\b${label}\\b\\s*[*_]*\\s*:\\s*(.+?)\\s*$`, "i");
  let found: T | null = null;

  for (const line of (text ?? "").split(/\r?\n/)) {
    const match = linePattern.exec(line);
    if (!match || isQuotedMachineLine(line, match.index)) continue;
    const value = match[1];
    const hits = vocabulary.filter((token) => new RegExp(`\\b${token}\\b`, "i").test(value));
    const first = FIRST_ASCII_WORD.exec(value)?.[0]?.toLowerCase();
    if (hits.length === 1 && first === hits[0]) found = hits[0];
  }
  return found;
}

export function parseFormalVerdict(text: string | null | undefined) {
  return parseVocabularyToken(text, "VERDICT", VERDICTS);
}

export function parseFormalConfidence(text: string | null | undefined) {
  return parseVocabularyToken(text, "CONFIDENCE", CONFIDENCE);
}

export function parseFormalBasis(text: string | null | undefined) {
  return parseVocabularyToken(text, "BASIS", BASES);
}

const SCORE_LINE = /\bSCORE\b\s*[*_]*\s*(c[0-9]+)\s*[*_]*\s*:\s*(.+?)\s*$/i;
const SCORE_VALUE = /^[\s*_`(\[>→•·]*([0-9]+)[\s.,;:!?)*_`\]]*$/;

export function parseFormalScores(
  text: string | null | undefined,
  criterionIds?: readonly string[] | ReadonlySet<string>
) {
  const allowed = criterionIds ? new Set(Array.from(criterionIds, (id) => id.toLowerCase())) : null;
  const scores: Record<string, number> = {};
  for (const line of (text ?? "").split(/\r?\n/)) {
    const match = SCORE_LINE.exec(line);
    if (!match || isQuotedMachineLine(line, match.index)) continue;
    const criterionId = match[1].toLowerCase();
    if (allowed && !allowed.has(criterionId)) continue;
    const valueMatch = SCORE_VALUE.exec(match[2]);
    if (!valueMatch) continue;
    const value = Number(valueMatch[1]);
    if (Number.isInteger(value) && value >= 1 && value <= 5) scores[criterionId] = value;
  }
  return scores;
}

const RUBRIC_NOTE_LINE = /\bRUBRIC-NOTE\b\s*[*_]*\s*:\s*(.+?)\s*$/i;

export function parseFormalRubricNote(text: string | null | undefined) {
  let found: string | null = null;
  for (const line of (text ?? "").split(/\r?\n/)) {
    const match = RUBRIC_NOTE_LINE.exec(line);
    if (!match || isQuotedMachineLine(line, match.index)) continue;
    const value = match[1].trim();
    if (value) found = value;
  }
  return found;
}

const CODE_SPAN = /`([^`\n]+)`/g;
const SLASH_PATH = /(?<![\w./-])([\w.-]+(?:\/[\w.-]+)+(?::[0-9]+)?)/g;
const FILE_SHAPED = /\.[A-Za-z]|:[0-9]+/;
const CODE_CHARACTER = /[./:_()\[\]=#-]/;

export function extractFormalCitations(text: string | null | undefined) {
  const body = text ?? "";
  const citations = new Set<string>();
  for (const match of body.matchAll(CODE_SPAN)) {
    const normalized = match[1].trim().toLowerCase().replace(/\s+/g, " ");
    if (normalized.length >= 2 && !normalized.includes(" ") && CODE_CHARACTER.test(normalized)) {
      citations.add(normalized);
    }
  }
  for (const match of body.matchAll(SLASH_PATH)) {
    if (!FILE_SHAPED.test(match[1])) continue;
    const normalized = match[1].trim().toLowerCase().replace(/[.,;:!?]+$/, "");
    if (normalized.length >= 2) citations.add(normalized);
  }
  return [...citations].sort();
}

export function parseFormalSignals(
  text: string | null | undefined,
  criterionIds?: readonly string[] | ReadonlySet<string>
): FormalSignals {
  return {
    verdict: parseFormalVerdict(text),
    confidence: parseFormalConfidence(text),
    basis: parseFormalBasis(text),
    scores: parseFormalScores(text, criterionIds),
    rubricNote: parseFormalRubricNote(text),
    citations: extractFormalCitations(text),
  };
}
