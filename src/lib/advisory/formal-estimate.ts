export type FormalProfileName = "quick" | "standard" | "deep" | "custom";
export type FormalConvergenceSetting = "off" | "auto" | "always";

export interface FormalProfileSettings {
  minimumRounds: number;
  maximumRounds: number;
  convergence: FormalConvergenceSetting;
  rubric: boolean;
  evidenceReceipts: boolean;
}

export interface ResolvedFormalProfile extends FormalProfileSettings {
  schema: "panely/formal-profile@1";
  profile: FormalProfileName;
  basedOn: Exclude<FormalProfileName, "custom">;
}

export const FORMAL_PROFILE_DEFAULTS: Record<Exclude<FormalProfileName, "custom">, FormalProfileSettings> = {
  quick: { minimumRounds: 2, maximumRounds: 2, convergence: "off", rubric: false, evidenceReceipts: false },
  standard: { minimumRounds: 2, maximumRounds: 3, convergence: "auto", rubric: true, evidenceReceipts: true },
  deep: { minimumRounds: 3, maximumRounds: 3, convergence: "always", rubric: true, evidenceReceipts: true },
};

export function resolveFormalProfile(input: {
  profile?: Exclude<FormalProfileName, "custom">;
  overrides?: Partial<FormalProfileSettings>;
} = {}): ResolvedFormalProfile {
  const basedOn = input.profile ?? "standard";
  const base = FORMAL_PROFILE_DEFAULTS[basedOn];
  const settings = { ...base, ...(input.overrides ?? {}) };
  const changed = (Object.keys(base) as Array<keyof FormalProfileSettings>).some((key) => settings[key] !== base[key]);
  return {
    schema: "panely/formal-profile@1",
    profile: changed ? "custom" : basedOn,
    basedOn,
    ...settings,
  };
}

export function resumeFormalProfile(snapshot: ResolvedFormalProfile): ResolvedFormalProfile {
  return { ...snapshot };
}

export interface FormalEstimateCatalogEntry {
  provider: string;
  selector: string;
  effectiveFrom: string;
  effectiveTo?: string;
  reviewAfter: string;
  inputUsdPerMillion?: number;
  outputUsdPerMillion?: number;
  secondsPerInvocation?: { low: number; high: number };
  pricingBasis: "api-list-price" | "subscription-unpriced" | "unknown";
}

export interface FormalEstimateCatalog {
  schema: "panely/formal-estimate-catalog@1";
  version: string;
  entries: FormalEstimateCatalogEntry[];
}

export interface FormalEstimateWorkItem {
  provider: string;
  selector: string;
  invocations: number;
  estimatedInputTokens?: number;
  estimatedOutputTokens?: number;
}

export interface FormalRunEstimate {
  catalogVersion: string;
  asOf: string;
  status: "available" | "partial" | "unknown" | "stale";
  estimatedUsd: number | null;
  durationSeconds: { low: number; high: number } | null;
  pricedItems: number;
  totalItems: number;
  unknown: Array<{ provider: string; selector: string; reason: string }>;
  caveats: string[];
}

function dateValue(value: string) {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function activeCatalogEntry(
  catalog: FormalEstimateCatalog,
  item: FormalEstimateWorkItem,
  asOfTime: number
) {
  return catalog.entries
    .filter((entry) => entry.provider === item.provider && entry.selector === item.selector)
    .filter((entry) => {
      const from = dateValue(entry.effectiveFrom);
      const to = entry.effectiveTo ? dateValue(entry.effectiveTo) : null;
      return from !== null && from <= asOfTime && (to === null || asOfTime < to);
    })
    .sort((left, right) => (dateValue(right.effectiveFrom) ?? 0) - (dateValue(left.effectiveFrom) ?? 0))[0];
}

export function estimateFormalRun(
  catalog: FormalEstimateCatalog,
  work: readonly FormalEstimateWorkItem[],
  asOf = new Date()
): FormalRunEstimate {
  const asOfTime = asOf.getTime();
  let estimatedUsd = 0;
  let pricedItems = 0;
  let durationLow = 0;
  let durationHigh = 0;
  let durationItems = 0;
  let stale = false;
  const unknown: FormalRunEstimate["unknown"] = [];

  for (const item of work) {
    const entry = activeCatalogEntry(catalog, item, asOfTime);
    if (!entry) {
      unknown.push({ provider: item.provider, selector: item.selector, reason: "no effective catalog entry" });
      continue;
    }
    const reviewAfter = dateValue(entry.reviewAfter);
    if (reviewAfter === null || asOfTime > reviewAfter) stale = true;
    if (entry.secondsPerInvocation) {
      durationLow += entry.secondsPerInvocation.low * item.invocations;
      durationHigh += entry.secondsPerInvocation.high * item.invocations;
      durationItems += 1;
    }
    const priced =
      entry.pricingBasis === "api-list-price" &&
      Number.isFinite(entry.inputUsdPerMillion) &&
      entry.inputUsdPerMillion! >= 0 &&
      Number.isFinite(entry.outputUsdPerMillion) &&
      entry.outputUsdPerMillion! >= 0 &&
      Number.isFinite(item.estimatedInputTokens) &&
      item.estimatedInputTokens! >= 0 &&
      Number.isFinite(item.estimatedOutputTokens) &&
      item.estimatedOutputTokens! >= 0;
    if (!priced) {
      unknown.push({
        provider: item.provider,
        selector: item.selector,
        reason: entry.pricingBasis === "subscription-unpriced"
          ? "subscription CLI usage is not itemized billing"
          : "pricing or token estimate is unavailable",
      });
      continue;
    }
    estimatedUsd += (
      item.estimatedInputTokens! * entry.inputUsdPerMillion! +
      item.estimatedOutputTokens! * entry.outputUsdPerMillion!
    ) / 1_000_000;
    pricedItems += 1;
  }

  const totalItems = work.length;
  const status = stale
    ? "stale"
    : pricedItems === totalItems && totalItems > 0
      ? "available"
      : pricedItems > 0
        ? "partial"
        : "unknown";
  const caveats = [
    "Cost is an estimate from catalog assumptions, not a bill.",
    "Subscription-backed CLI access may not map to per-token API pricing.",
  ];
  if (stale) caveats.push("At least one effective catalog entry is past its review date.");
  if (unknown.length) caveats.push("Unknown or unpriced work is excluded from the numeric estimate.");
  return {
    catalogVersion: catalog.version,
    asOf: asOf.toISOString(),
    status,
    estimatedUsd: pricedItems ? Math.round(estimatedUsd * 1_000_000) / 1_000_000 : null,
    durationSeconds: durationItems
      ? { low: durationLow, high: durationHigh }
      : null,
    pricedItems,
    totalItems,
    unknown,
    caveats,
  };
}

export interface FormalReportedUsageInput {
  provider: string;
  reported: boolean;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export interface FormalReportedUsage {
  provider: string;
  source: "cli-reported";
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export function collectFormalReportedUsage(inputs: readonly FormalReportedUsageInput[]) {
  const usage: FormalReportedUsage[] = [];
  for (const input of inputs) {
    if (!input.reported) continue;
    const row: FormalReportedUsage = { provider: input.provider, source: "cli-reported" };
    if (Number.isFinite(input.inputTokens) && input.inputTokens! >= 0) row.inputTokens = input.inputTokens;
    if (Number.isFinite(input.outputTokens) && input.outputTokens! >= 0) row.outputTokens = input.outputTokens;
    if (Number.isFinite(input.totalTokens) && input.totalTokens! >= 0) row.totalTokens = input.totalTokens;
    if (row.inputTokens !== undefined || row.outputTokens !== undefined || row.totalTokens !== undefined) usage.push(row);
  }
  return usage;
}
