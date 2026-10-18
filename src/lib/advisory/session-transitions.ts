import type { AdvisoryEvent, AdvisorySession } from "../../types/advisory.ts";

export function continueAdvisorySession<T extends AdvisorySession>(session: T): T {
  return {
    ...session,
    status: "active",
    completedAt: undefined,
    outcome: undefined,
    rounds: "persistent",
    paused: false,
  };
}

export type ForkEventResult =
  | { ok: true; events: AdvisoryEvent[]; sourceIndex: number }
  | { ok: false; error: string };

export function buildForkEvents(
  source: Pick<AdvisorySession, "topic" | "title" | "events">,
  forkedAtEvent: string,
  options: { timestamp?: string; markerId?: string } = {}
): ForkEventResult {
  const sourceEvents = Array.isArray(source.events) ? source.events : [];
  const sourceIndex = sourceEvents.findIndex((event) => event.id === forkedAtEvent);
  if (sourceIndex < 0) return { ok: false, error: "Fork event not found in source session." };
  const timestamp = options.timestamp ?? new Date().toISOString();
  const marker: AdvisoryEvent = {
    id: options.markerId ?? `evt_fork_${Date.now()}`,
    timestamp,
    type: "start",
    speaker: "System",
    emoji: "🔀",
    role: "supervisor",
    text: `🔀 **Forked session.** This session was branched from "${source.title || source.topic}" at event ${sourceIndex + 1} of ${sourceEvents.length}.\n\nAll prior context has been preserved. Continue the discussion from this point.`,
  };
  return {
    ok: true,
    events: [...structuredClone(sourceEvents.slice(0, sourceIndex + 1)), marker],
    sourceIndex,
  };
}
