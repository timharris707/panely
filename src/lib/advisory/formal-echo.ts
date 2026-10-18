import type { FormalBasisToken, FormalVerdictToken } from "./formal-signals.ts";

export type FormalEchoBand = "low" | "moderate" | "high" | "not-computed";

export interface FormalEchoSeat {
  seat: string;
  usable: boolean;
  provider?: string | null;
  verdict: FormalVerdictToken | null;
  basis?: FormalBasisToken | null;
  citations?: readonly string[];
}

export interface FormalEchoAnalysis {
  band: FormalEchoBand;
  advisoryOnly: true;
  explanation: string;
  considered: number;
  flippers: number;
  flippersTowardMajority: number;
  majority: FormalVerdictToken | null;
  citationOverlap: number | null;
  providerDiversity: {
    knownProviders: number;
    knownSeats: number;
    ratio: number | null;
    repeatedProvider: boolean;
  };
  basis: Record<FormalBasisToken | "unknown", number>;
}

function strictMajority(values: Array<FormalVerdictToken | null>) {
  const counts = new Map<FormalVerdictToken, number>();
  for (const value of values) if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  const voted = [...counts.values()].reduce((sum, count) => sum + count, 0);
  if (voted === 0) return null;
  const ordered = [...counts.entries()].sort((left, right) => right[1] - left[1]);
  return ordered[0][1] * 2 > voted ? ordered[0][0] : null;
}

function pairwiseCitationOverlap(citationSets: readonly (readonly string[])[]) {
  const ratios: number[] = [];
  for (let left = 0; left < citationSets.length; left += 1) {
    for (let right = left + 1; right < citationSets.length; right += 1) {
      const a = new Set(citationSets[left].map((citation) => citation.toLowerCase()));
      const b = new Set(citationSets[right].map((citation) => citation.toLowerCase()));
      const union = new Set([...a, ...b]);
      if (union.size === 0) continue;
      const intersection = [...a].filter((citation) => b.has(citation)).length;
      ratios.push(intersection / union.size);
    }
  }
  return ratios.length ? ratios.reduce((sum, ratio) => sum + ratio, 0) / ratios.length : null;
}

export function analyzeFormalEcho(
  previousRound: readonly FormalEchoSeat[] | null | undefined,
  finalRound: readonly FormalEchoSeat[] | null | undefined
): FormalEchoAnalysis {
  const previousBySeat = new Map((previousRound ?? []).filter((seat) => seat.usable).map((seat) => [seat.seat, seat]));
  const considered = (finalRound ?? []).filter((seat) => seat.usable && previousBySeat.has(seat.seat));
  const emptyBasis = { independent: 0, evidence: 0, deference: 0, unknown: 0 };
  if (considered.length < 2) {
    return {
      band: "not-computed",
      advisoryOnly: true,
      explanation: "Not computed: fewer than two seats were usable in both final rounds.",
      considered: considered.length,
      flippers: 0,
      flippersTowardMajority: 0,
      majority: null,
      citationOverlap: null,
      providerDiversity: { knownProviders: 0, knownSeats: 0, ratio: null, repeatedProvider: false },
      basis: emptyBasis,
    };
  }

  const majority = strictMajority(considered.map((seat) => seat.verdict));
  let flippers = 0;
  let flippersTowardMajority = 0;
  for (const seat of considered) {
    const previous = previousBySeat.get(seat.seat)!;
    if (previous.verdict !== seat.verdict) {
      flippers += 1;
      if (majority && seat.verdict === majority && previous.verdict !== majority) flippersTowardMajority += 1;
    }
  }

  const citationOverlap = pairwiseCitationOverlap(considered.map((seat) => seat.citations ?? []));
  const basis = { ...emptyBasis };
  for (const seat of considered) basis[seat.basis ?? "unknown"] += 1;
  const providers = considered.map((seat) => seat.provider?.trim()).filter((provider): provider is string => Boolean(provider));
  const knownProviders = new Set(providers).size;
  const repeatedProvider = knownProviders < providers.length;
  const providerDiversity = {
    knownProviders,
    knownSeats: providers.length,
    ratio: providers.length ? knownProviders / providers.length : null,
    repeatedProvider,
  };

  const strongFlip = flippersTowardMajority / considered.length >= 0.5;
  const anyDeference = basis.deference > 0;
  const highOverlap = citationOverlap !== null && citationOverlap >= 0.6;
  const moderateOverlap = citationOverlap !== null && citationOverlap >= 0.3;
  let band: Exclude<FormalEchoBand, "not-computed">;
  if (repeatedProvider) {
    band = strongFlip && anyDeference ? "high" : strongFlip || anyDeference ? "moderate" : "low";
  } else if ((strongFlip || anyDeference) && highOverlap) {
    band = "high";
  } else if (strongFlip || anyDeference || moderateOverlap) {
    band = "moderate";
  } else {
    band = "low";
  }

  const overlapText = citationOverlap === null ? "unavailable" : `${Math.round(citationOverlap * 100)}%`;
  const providerNote = repeatedProvider
    ? " Shared-provider citation overlap is expected and is not counted as echo on its own."
    : "";
  return {
    band,
    advisoryOnly: true,
    explanation: `${band[0].toUpperCase()}${band.slice(1)} echo risk: ${flippersTowardMajority}/${considered.length} seats flipped toward the final majority, ${overlapText} mean citation overlap, and ${basis.deference} deference declaration(s).${providerNote} This flags possible echo; it does not prove independence.`,
    considered: considered.length,
    flippers,
    flippersTowardMajority,
    majority,
    citationOverlap,
    providerDiversity,
    basis,
  };
}
