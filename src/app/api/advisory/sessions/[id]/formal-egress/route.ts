import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/local-user";
import { getAdvisorySession, saveAdvisorySession } from "@/lib/advisory-session-store";
import { evaluateSessionAccess } from "@/lib/advisory/session-access";
import { requireKnownFormalState } from "@/lib/advisory/formal-protocol";
import { buildSourcePacket } from "@/lib/advisory/source-packet";
import { buildFormalRoundOneEgressPreview } from "@/lib/advisory/formal-board-v2";
import { DEFAULT_PROVIDER_MODEL_ID } from "@/lib/ai/providers";

function previewFor(session: NonNullable<ReturnType<typeof getAdvisorySession>>) {
  const state = requireKnownFormalState(session.formalBoard);
  if (state.protocol !== "advisory-board/formal@2") throw new Error("Exact egress acceptance is available only for formal@2 sessions.");
  if (!state.rubricRequested || !state.rubric) throw new Error("A minted rubric is required before the Round 1 preview.");
  const sourcePacket = buildSourcePacket({ topic: session.topic, referenceContext: session.referenceContext });
  if (sourcePacket.hash !== state.sourcePacketHash) throw new Error("Source packet drifted; refusing to preview a changed source.");
  return buildFormalRoundOneEgressPreview({
    sessionId: session.id,
    sourcePacket,
    agents: session.agents,
    roles: Object.fromEntries(state.seats.map((seat) => [seat.agentId, seat.role])),
    modelIds: Object.fromEntries(session.agents.map((agentId) => [agentId, session.agentModelOverrides?.[agentId] || session.model || DEFAULT_PROVIDER_MODEL_ID])),
    responseInstruction: "Give a focused, evidence-aware review.",
    workingDirectory: state.workingDirectory,
    state,
  });
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    const { id } = await params;
    const session = getAdvisorySession(id);
    if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });
    const access = evaluateSessionAccess(session, user.id, "read");
    if (!access.allowed) return NextResponse.json({ error: access.message, code: access.code }, { status: access.status });
    return NextResponse.json({ formalEgressPreview: previewFor(session), formalEstimate: session.formalBoard?.protocol === "advisory-board/formal@2" ? session.formalBoard.estimate : undefined });
  } catch (error) {
    return NextResponse.json({ error: String(error) }, { status: 409 });
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    const { id } = await params;
    const session = getAdvisorySession(id);
    if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });
    const access = evaluateSessionAccess(session, user.id, "egress");
    if (!access.allowed) return NextResponse.json({ error: access.message, code: access.code }, { status: access.status });
    const preview = previewFor(session);
    const body = await req.json();
    const accepted = Array.isArray(body?.acceptedEnvelopeHashes) ? body.acceptedEnvelopeHashes.filter((value: unknown): value is string => typeof value === "string") : [];
    const expected = preview.previews.map((item) => item.envelopeSha256);
    if (accepted.length !== expected.length || !expected.every((hash) => accepted.includes(hash))) {
      return NextResponse.json({ error: "Accepted hashes do not exactly match the current Round 1 envelope preview.", formalEgressPreview: preview }, { status: 428 });
    }
    const state = requireKnownFormalState(session.formalBoard);
    if (state.protocol !== "advisory-board/formal@2") throw new Error("Formal protocol changed during acceptance.");
    const updated = saveAdvisorySession({
      ...session,
      lastError: undefined,
      formalBoard: {
        ...state,
        egress: {
          ...state.egress,
          acceptedEnvelopeHashes: [...new Set([...state.egress.acceptedEnvelopeHashes, ...accepted])],
          previews: [...state.egress.previews.filter((item) => item.phase !== "round-1"), ...preview.previews],
        },
      },
    });
    return NextResponse.json({ session: updated, formalEgressPreview: preview, accepted: true });
  } catch (error) {
    return NextResponse.json({ error: String(error) }, { status: 409 });
  }
}
