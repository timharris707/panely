import type { CliSpawnEnvelope } from "../ai/spawn-envelope.ts";

export const DERIVED_EGRESS_POLICY_SCHEMA = "panely/derived-egress-policy@1" as const;

export type AdvisoryEgressPhase =
  | "rubric"
  | "round-1"
  | "rebuttal"
  | "convergence"
  | "chair"
  | "revision"
  | "addendum"
  | "endorsement";

export interface DerivedEgressPolicy {
  schema: typeof DERIVED_EGRESS_POLICY_SCHEMA;
  destinations: readonly string[];
  phases: readonly AdvisoryEgressPhase[];
  providerDerivedOnly: true;
  mayQuoteAcceptedSource: true;
  directSourceOrUserBytesRequireAcceptedEnvelope: true;
}

export interface EgressConsentSet {
  acceptedEnvelopeHashes: string[];
  derivedPolicy?: DerivedEgressPolicy;
}

export function buildDerivedEgressPolicy(input: {
  destinations: string[];
  phases?: AdvisoryEgressPhase[];
}): DerivedEgressPolicy {
  const phases: AdvisoryEgressPhase[] = input.phases
    ? [...input.phases]
    : ["rebuttal", "convergence", "chair"];
  return Object.freeze({
    schema: DERIVED_EGRESS_POLICY_SCHEMA,
    destinations: Object.freeze(Array.from(new Set(input.destinations)).sort()),
    phases: Object.freeze(Array.from(new Set(phases))),
    providerDerivedOnly: true,
    mayQuoteAcceptedSource: true,
    directSourceOrUserBytesRequireAcceptedEnvelope: true,
  });
}

export function evaluateEgressConsent(input: {
  envelope: CliSpawnEnvelope;
  phase: AdvisoryEgressPhase;
  contentClass: "direct-source-or-user" | "provider-derived";
  consent: EgressConsentSet;
}) {
  if (input.consent.acceptedEnvelopeHashes.includes(input.envelope.envelopeSha256)) {
    return { allowed: true as const, basis: "exact-envelope" as const };
  }
  if (input.contentClass === "direct-source-or-user") {
    return {
      allowed: false as const,
      basis: "fresh-consent-required" as const,
      message: "Direct source or user bytes are outside the accepted immutable spawn-envelope set.",
    };
  }
  const policy = input.consent.derivedPolicy;
  if (
    policy?.providerDerivedOnly === true &&
    policy.destinations.includes(input.envelope.requestedSelector) &&
    policy.phases.includes(input.phase)
  ) {
    return { allowed: true as const, basis: "declared-derived-policy" as const };
  }
  return {
    allowed: false as const,
    basis: "fresh-consent-required" as const,
    message: "This provider-derived destination or phase was not disclosed in the accepted policy.",
  };
}
