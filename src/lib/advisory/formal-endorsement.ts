export const FORMAL_ENDORSEMENT_CHOICES = ["ENDORSE", "OBJECT", "ABSTAIN"] as const;
export type FormalEndorsementChoice = (typeof FORMAL_ENDORSEMENT_CHOICES)[number];

export interface FormalEndorsementSeat {
  seat: string;
  status: "available" | "failed" | "dropped";
  reason?: string;
}

export interface FormalEndorsementResponse {
  changeId: string;
  seat: string;
  choice: FormalEndorsementChoice;
  reason?: string;
}

export interface FormalEndorsementVote extends FormalEndorsementResponse {
  dropped: boolean;
}

export interface FormalEditEndorsement {
  changeId: string;
  votes: FormalEndorsementVote[];
  boardEndorsed: boolean;
  reason: string;
}

export type FormalEndorsementResult =
  | { ok: true; edits: FormalEditEndorsement[]; boardEndorsed: boolean }
  | { ok: false; errors: string[] };

/**
 * A strict endorsement requires at least two active seats and unanimous ENDORSE
 * votes from every active seat. Failed/dropped seats are recorded as dropped
 * abstentions; they never become synthetic endorsements and do not count toward quorum.
 */
export function buildFormalEndorsement(input: {
  changeIds: readonly string[];
  seats: readonly FormalEndorsementSeat[];
  responses: readonly FormalEndorsementResponse[];
}): FormalEndorsementResult {
  const errors: string[] = [];
  const changeIds = [...new Set(input.changeIds)].sort();
  const seatMap = new Map(input.seats.map((seat) => [seat.seat, seat]));
  if (seatMap.size !== input.seats.length) errors.push("seat names must be unique");
  const responseMap = new Map<string, FormalEndorsementResponse>();
  for (const response of input.responses) {
    const key = `${response.changeId}\u0000${response.seat}`;
    if (!changeIds.includes(response.changeId)) errors.push(`response names unknown change ${response.changeId}`);
    if (!seatMap.has(response.seat)) errors.push(`response names unknown seat ${response.seat}`);
    if (!FORMAL_ENDORSEMENT_CHOICES.includes(response.choice)) errors.push(`response has invalid choice ${response.choice}`);
    if (responseMap.has(key)) errors.push(`duplicate response for ${response.changeId}/${response.seat}`);
    responseMap.set(key, response);
  }
  if (errors.length) return { ok: false, errors };

  const sortedSeats = [...input.seats].sort((left, right) => left.seat.localeCompare(right.seat));
  const edits = changeIds.map((changeId): FormalEditEndorsement => {
    const votes = sortedSeats.map((seat): FormalEndorsementVote => {
      const supplied = responseMap.get(`${changeId}\u0000${seat.seat}`);
      if (seat.status !== "available") {
        return Object.freeze({
          changeId,
          seat: seat.seat,
          choice: "ABSTAIN",
          reason: seat.reason ?? `Seat ${seat.status}`,
          dropped: true,
        });
      }
      return Object.freeze({
        changeId,
        seat: seat.seat,
        choice: supplied?.choice ?? "ABSTAIN",
        ...(supplied?.reason ? { reason: supplied.reason } : {}),
        dropped: false,
      });
    });
    const active = votes.filter((vote) => !vote.dropped);
    const boardEndorsed = active.length >= 2 && active.every((vote) => vote.choice === "ENDORSE");
    const reason = active.length < 2
      ? "Strict endorsement requires at least two active seats."
      : boardEndorsed
        ? "Every active seat endorsed the edit."
        : "At least one active seat objected or abstained.";
    return Object.freeze({
      changeId,
      votes: Object.freeze(votes) as unknown as FormalEndorsementVote[],
      boardEndorsed,
      reason,
    });
  });
  return {
    ok: true,
    edits: Object.freeze(edits) as unknown as FormalEditEndorsement[],
    boardEndorsed: edits.length > 0 && edits.every((edit) => edit.boardEndorsed),
  };
}

