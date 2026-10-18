import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { getCurrentUser } from "@/lib/local-user";
import {
  getAdvisorySession,
  listAdvisorySessions,
  saveAdvisorySession,
  type AdvisorySessionRecord,
} from "@/lib/advisory-session-store";
import type { ModelHealthResult } from "@/lib/ai/model-health";
import { buildSessionProviderDisclosureForRequest } from "@/lib/advisory/provider-disclosure-gates";
import { createFormalBoardStateV2 } from "@/lib/advisory/formal-board";
import { buildFormalDirectEgressPreview, buildFormalV2Estimate } from "@/lib/advisory/formal-board-v2";
import { resolveFormalProfile, type FormalProfileSettings } from "@/lib/advisory/formal-estimate";
import { buildSourcePacket } from "@/lib/advisory/source-packet";
import { buildLocalProjectStartSummary } from "@/lib/advisory/local-project-summary";
import type { AdvisorySessionMode } from "@/types/advisory";
import type { SourceKind } from "@/lib/advisory/provider-disclosure";
import { DEFAULT_PROVIDER_MODEL_ID, findProviderModelById } from "@/lib/ai/providers";
import { evaluateSessionAccess } from "@/lib/advisory/session-access";
import { buildForkEvents } from "@/lib/advisory/session-transitions";

const DEFAULT_REFERENCE_CONTEXT_BUDGET_CHARS = 50_000;
const MAX_REFERENCE_CONTEXT_BUDGET_CHARS = 1_000_000;

function resolveReferenceContextBudget(value: unknown) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_REFERENCE_CONTEXT_BUDGET_CHARS;
  return Math.min(Math.trunc(parsed), MAX_REFERENCE_CONTEXT_BUDGET_CHARS);
}

function selectedModelIds(defaultModel: unknown, overrides: unknown) {
  const ids = new Set<string>();
  ids.add(typeof defaultModel === "string" && defaultModel ? defaultModel : DEFAULT_PROVIDER_MODEL_ID);
  if (overrides && typeof overrides === "object" && !Array.isArray(overrides)) {
    for (const value of Object.values(overrides)) {
      if (typeof value === "string" && value) ids.add(value);
    }
  }
  return Array.from(ids);
}

function summarizeUnhealthyModels(results: ModelHealthResult[]) {
  return results
    .filter((result) => !result.ok)
    .map((result) => `${result.name} (${result.model}): ${result.error || result.status}`);
}

function normalizeMode(mode: unknown): AdvisorySessionMode | null {
  return mode === "roundtable" || mode === "competitive" || mode === "formal-board"
    ? mode
    : null;
}

function sourceKindsFromValue(value: unknown): SourceKind[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const sourceKinds = value.filter((item): item is SourceKind => item === "attached-file" || item === "local-project");
  return sourceKinds.length ? Array.from(new Set(sourceKinds)) : undefined;
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    const sessions = listAdvisorySessions(user.id);

    // Return lightweight list (no events)
    const list = sessions.map(({ events: _events, ...rest }) => ({
      ...rest,
      eventCount: _events?.length ?? 0,
      lastEvent: _events?.length ? _events[_events.length - 1] : null,
      access: {
        legacyOwnerless: typeof rest.userId !== "string",
        readOnly: typeof rest.userId !== "string",
        adoptionAvailable: typeof rest.userId !== "string",
      },
    }));
    return NextResponse.json({ sessions: list });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();
    const { topic, mode, agents, model, personaOverlays, personaOverlaysList, aiPersonas, rounds, pacing, responseLength, extendedThinking, specialist, specialistAgent, forkedFrom, forkedAtEvent, referenceContext, referenceContextBudgetChars, agentModelOverrides, agentPersonalityTraits, agentCommunicationStyles, agentIntensityLevels, agentResponseLengths, agentThinkingLevels, moderator, competitiveVoteMode, competitiveTopCount, formalConvergence, formalProfile, formalProfileOverrides, formalRubric, formalSeverityPreference } = body;

    if (!topic || !mode) {
      return NextResponse.json({ error: "topic and mode are required" }, { status: 400 });
    }

    const resolvedMode = normalizeMode(mode);
    if (!resolvedMode) {
      return NextResponse.json({ error: "mode must be roundtable, competitive, or formal-board" }, { status: 400 });
    }

    let forkEvents: AdvisorySessionRecord["events"] | undefined;
    if (forkedFrom || forkedAtEvent) {
      if (typeof forkedFrom !== "string" || typeof forkedAtEvent !== "string") {
        return NextResponse.json({ error: "A fork requires both forkedFrom and forkedAtEvent." }, { status: 400 });
      }
      const sourceSession = getAdvisorySession(forkedFrom);
      if (!sourceSession) return NextResponse.json({ error: "Fork source session not found." }, { status: 404 });
      const access = evaluateSessionAccess(sourceSession, user.id, "mutate");
      if (!access.allowed) {
        return NextResponse.json({ error: access.message, code: access.code }, { status: access.status });
      }
      const fork = buildForkEvents(sourceSession, forkedAtEvent);
      if (!fork.ok) return NextResponse.json({ error: fork.error }, { status: 400 });
      forkEvents = fork.events;
    }

    const requestedPreviewId = typeof body.formalEgressPreviewId === "string" ? body.formalEgressPreviewId : undefined;
    if (requestedPreviewId && !/^session-[0-9]+-[a-f0-9]{8}$/.test(requestedPreviewId)) {
      return NextResponse.json({ error: "Invalid Formal Board egress preview ID." }, { status: 400 });
    }
    const id = requestedPreviewId || `session-${Date.now()}-${randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const resolvedReferenceContextBudget = resolveReferenceContextBudget(referenceContextBudgetChars);
    const sourceKinds = sourceKindsFromValue(body.sourceKinds);
    const localProjectFileCount = Math.max(0, Math.trunc(Number(body.localProjectFileCount || 0)));
    const localProjectSummary = buildLocalProjectStartSummary(sourceKinds, localProjectFileCount);
    const requestedModelIds = selectedModelIds(model, agentModelOverrides);
    const unknownModelIds = requestedModelIds.filter((modelId) => !findProviderModelById(modelId));
    if (unknownModelIds.length) {
      return NextResponse.json({ error: "Unknown model selection.", modelIds: unknownModelIds }, { status: 400 });
    }
    const sessionDisclosure = buildSessionProviderDisclosureForRequest(body || {});
    const { disclosure } = sessionDisclosure;
    if (!sessionDisclosure.allowed) {
      return NextResponse.json(
        {
          error: "Provider disclosure must be accepted before starting a session with unknown or non-public source material.",
          providerDisclosure: disclosure,
        },
        { status: 400 }
      );
    }
    const { probeSelectedModelHealth } = await import("@/lib/ai/model-health");
    const modelHealth = probeSelectedModelHealth(requestedModelIds);
    const unhealthyModels = summarizeUnhealthyModels(modelHealth);
    if (unhealthyModels.length > 0) {
      return NextResponse.json(
        {
          error: "One or more selected models failed local CLI preflight.",
          models: modelHealth,
          details: unhealthyModels,
        },
        { status: 400 }
      );
    }

    const isCompetitive = resolvedMode === "competitive";
    const isFormalBoard = resolvedMode === "formal-board";
    const resolvedFormalConvergence = formalConvergence === "off" || formalConvergence === "always" ? formalConvergence : "auto";
    const resolvedCompetitiveVoteMode: "agent-winner" | "top-ideas" = competitiveVoteMode === "top-ideas" ? "top-ideas" : "agent-winner";
    const resolvedCompetitiveTopCount = Math.max(1, Math.min(10, Number(competitiveTopCount) || 3));
    const competitiveState = isCompetitive ? {
      phase: "pitch" as const,
      voteMode: resolvedCompetitiveVoteMode,
      topCount: resolvedCompetitiveTopCount,
      pitches: {} as Record<string, string>,
      votes: [] as Array<{ voter: string; votedFor: string; reasoning: string }>,
      winner: null,
      voteTally: {} as Record<string, number>,
    } : undefined;

    const sourcePacket = isFormalBoard
      ? buildSourcePacket({
          topic: String(topic),
          referenceContext: referenceContext ? String(referenceContext).slice(0, resolvedReferenceContextBudget) : undefined,
        })
      : null;
    const selectedProfile = formalProfile === "quick" || formalProfile === "deep" ? formalProfile : "standard";
    const rawOverrides = formalProfileOverrides && typeof formalProfileOverrides === "object" && !Array.isArray(formalProfileOverrides)
      ? formalProfileOverrides as Partial<FormalProfileSettings>
      : {};
    const profile = resolveFormalProfile({
      profile: selectedProfile,
      overrides: {
        ...(Number.isInteger(rawOverrides.minimumRounds) ? { minimumRounds: Math.max(2, Math.min(3, rawOverrides.minimumRounds!)) } : {}),
        ...(Number.isInteger(rawOverrides.maximumRounds) ? { maximumRounds: Math.max(2, Math.min(3, rawOverrides.maximumRounds!)) } : {}),
        ...(rawOverrides.convergence === "off" || rawOverrides.convergence === "always" || rawOverrides.convergence === "auto" ? { convergence: rawOverrides.convergence } : {}),
        ...(typeof rawOverrides.rubric === "boolean" ? { rubric: rawOverrides.rubric } : {}),
        ...(typeof rawOverrides.evidenceReceipts === "boolean" ? { evidenceReceipts: rawOverrides.evidenceReceipts } : {}),
        ...(typeof formalRubric === "boolean" ? { rubric: formalRubric } : {}),
      },
    });
    if (profile.maximumRounds < profile.minimumRounds) {
      return NextResponse.json({ error: "Formal profile maximumRounds must be greater than or equal to minimumRounds." }, { status: 400 });
    }
    const formalAgents = Array.isArray(agents) ? agents.filter((value): value is string => typeof value === "string" && Boolean(value)) : [];
    const formalRoles = aiPersonas && Array.isArray(aiPersonas)
      ? Object.fromEntries(aiPersonas.map((persona: { name?: string; role?: string }) => [persona.name || "", persona.role || "Formal reviewer"]))
      : {};
    const formalModelIds = Object.fromEntries(formalAgents.map((agentId) => [agentId, agentModelOverrides?.[agentId] || model || DEFAULT_PROVIDER_MODEL_ID]));
    const directPreview = sourcePacket ? buildFormalDirectEgressPreview({
      sessionId: id,
      sourcePacket,
      agents: formalAgents,
      roles: formalRoles,
      modelIds: formalModelIds,
      responseInstruction: "Give a focused, evidence-aware review.",
      rubricRequested: profile.rubric,
    }) : null;
    const acceptedEnvelopeHashes = body.formalEgressConsent && typeof body.formalEgressConsent === "object" && !Array.isArray(body.formalEgressConsent) && Array.isArray(body.formalEgressConsent.acceptedEnvelopeHashes)
      ? body.formalEgressConsent.acceptedEnvelopeHashes.filter((value: unknown): value is string => typeof value === "string")
      : [];
    const expectedHashes = directPreview?.previews.map((preview) => preview.envelopeSha256) ?? [];
    const hasExactFormalConsent = expectedHashes.length > 0 && expectedHashes.length === acceptedEnvelopeHashes.length && expectedHashes.every((hash) => acceptedEnvelopeHashes.includes(hash));
    const tentativeFormalState = sourcePacket && directPreview ? createFormalBoardStateV2({
      sessionId: id,
      agents: formalAgents,
      agentRoles: formalRoles,
      agentModels: formalModelIds,
      sourcePacket,
      profile,
      workingDirectory: directPreview.workingDirectory,
      acceptedEnvelopeHashes,
      derivedPolicy: disclosure.derivedEgressPolicy,
      previews: directPreview.previews,
    }) : undefined;
    const formalEstimate = tentativeFormalState ? buildFormalV2Estimate(tentativeFormalState) : undefined;
    if (isFormalBoard && directPreview && !hasExactFormalConsent) {
      return NextResponse.json({
        error: "Accept the exact Formal Board CLI envelope previews before creating this session.",
        formalEgressPreview: directPreview,
        formalEstimate,
        providerDisclosure: disclosure,
      }, { status: 428 });
    }
    const formalBoardState = sourcePacket
      ? { ...tentativeFormalState!, estimate: formalEstimate }
      : undefined;

    const startText = isCompetitive
      ? `⚔️ **Competitive Ideation started.**\n\n**Topic:** ${topic}\n\n**Mode:** Competitive Ideation | **Model:** ${model || DEFAULT_PROVIDER_MODEL_ID}${localProjectSummary}\n\n**Competitors:** ${(agents || []).join(", ") || "TBD"}\n\n**Round 1 — PITCH:** Each agent pitches ${resolvedCompetitiveVoteMode === "top-ideas" ? "their top three improvement ideas" : "their boldest idea"}.\n**Round 2 — CRITIQUE:** Agents stress-test the ideas by name.\n**Round 3 — VOTE:** ${resolvedCompetitiveVoteMode === "top-ideas" ? `Each agent votes for the top ${resolvedCompetitiveTopCount} ideas overall.` : "Each agent votes for the best idea (not their own) with reasoning."}\n\nLet the competition begin...`
      : isFormalBoard
      ? `🧾 **Formal Board Review v2 started.**\n\n**Topic:** ${topic}\n\n**Mode:** Formal Board Review | **Profile:** ${profile.profile} | **Model:** ${model || DEFAULT_PROVIDER_MODEL_ID}${localProjectSummary}\n\n**Source packet SHA-256:** ${sourcePacket?.hash || "pending"}\n\n**Seats:** ${(agents || []).join(", ") || "TBD"}\n\n${profile.rubric ? "**Rubric:** independent proposals and strict chair merge before Round 1.\n" : ""}**Round 1 — INDEPENDENT REVIEW:** Each seat reviews the accepted source packet in a temporary working directory.\n**Round 2 — REBUTTAL:** Seats receive provider-derived Round 1 output and update or challenge the board.\n**Final — VERDICT:** Panely produces versioned score, echo, estimate, and verdict artifacts.\n\nStanding by for formal board inputs...`
      : `🚀 **Session started.**\n\n**Topic:** ${topic}\n\n**Mode:** Roundtable | **Model:** ${model || DEFAULT_PROVIDER_MODEL_ID}${localProjectSummary}\n\n**Participants:** ${(agents || []).join(", ") || "TBD"}\n\nStanding by for agent inputs...`;

    const session: AdvisorySessionRecord = {
      id,
      userId: user.id,
      topic,
      mode: resolvedMode,
      agents: agents || [],
      status: "active",
      createdAt: now,
      model: model || DEFAULT_PROVIDER_MODEL_ID,
      personaOverlays: personaOverlays || [],
      personaOverlaysList: personaOverlaysList || undefined,
      aiPersonas: aiPersonas || undefined,
      rounds: rounds ?? 3,
      pacing: pacing || "instant",
      responseLength: responseLength || "balanced",
      extendedThinking: extendedThinking || false,
      specialist: specialist || false,
      specialistAgent: specialistAgent || null,
      forkedFrom: forkedFrom || null,
      forkedAtEvent: forkedAtEvent || null,
      referenceContext: referenceContext ? String(referenceContext).slice(0, resolvedReferenceContextBudget) : undefined,
      referenceContextBudgetChars: resolvedReferenceContextBudget,
      ...(sourceKinds ? { sourceKinds } : {}),
      ...(localProjectFileCount > 0 ? { localProjectFileCount } : {}),
      paused: false,
      ...(agentPersonalityTraits && Object.keys(agentPersonalityTraits).length > 0 ? { agentPersonalityTraits } : {}),
      ...(agentCommunicationStyles && Object.keys(agentCommunicationStyles).length > 0 ? { agentCommunicationStyles } : {}),
      ...(agentIntensityLevels && Object.keys(agentIntensityLevels).length > 0 ? { agentIntensityLevels } : {}),
      ...(agentResponseLengths && Object.keys(agentResponseLengths).length > 0 ? { agentResponseLengths } : {}),
      ...(agentThinkingLevels && Object.keys(agentThinkingLevels).length > 0 ? { agentThinkingLevels } : {}),
      providerDisclosure: {
        ...sessionDisclosure.persisted,
      },
      ...(agentModelOverrides && Object.keys(agentModelOverrides).length > 0 ? { agentModelOverrides } : {}),
      ...(competitiveState ? { competitive: competitiveState } : {}),
      ...(formalBoardState ? { formalBoard: formalBoardState } : {}),
      ...(isCompetitive ? { competitiveVoteMode: resolvedCompetitiveVoteMode, competitiveTopCount: resolvedCompetitiveTopCount } : {}),
      ...(isFormalBoard ? { formalConvergence: resolvedFormalConvergence } : {}),
      ...(isFormalBoard ? { formalSeverityPreference: formalSeverityPreference === "critical-high" || formalSeverityPreference === "critical-only" ? formalSeverityPreference : "all" } : {}),
      ...(moderator ? { moderator } : {}),
      modelHealthSnapshot: modelHealth,
      events: forkEvents || [
        {
          id: "evt_001",
          timestamp: now,
          type: "start",
          speaker: moderator || "Henry",
          emoji: isCompetitive ? "⚔️" : "⚡",
          role: moderator ? "moderator" : "supervisor",
          text: startText,
        },
      ],
    };

    saveAdvisorySession(session);

    return NextResponse.json({ session });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
