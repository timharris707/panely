import type {
  FormalBoardState,
  FormalBoardStateV1,
  FormalBoardStateV2,
  FormalBoardVerdict,
  FormalBoardVerdictV1,
  FormalBoardVerdictV2,
} from "../../types/advisory.ts";

export const FORMAL_PROTOCOLS = ["advisory-board/formal@1", "advisory-board/formal@2"] as const;
export const FORMAL_VERDICT_SCHEMAS = ["advisory-board/verdict@1", "advisory-board/verdict@2"] as const;

export class UnsupportedFormalProtocolError extends Error {
  readonly protocol: unknown;

  constructor(protocol: unknown) {
    super(`Unsupported Formal Board protocol: ${String(protocol)}`);
    this.name = "UnsupportedFormalProtocolError";
    this.protocol = protocol;
  }
}

export class UnsupportedFormalVerdictSchemaError extends Error {
  readonly schema: unknown;

  constructor(schema: unknown) {
    super(`Unsupported Formal Board verdict schema: ${String(schema)}`);
    this.name = "UnsupportedFormalVerdictSchemaError";
    this.schema = schema;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function requireKnownFormalState(value: unknown): FormalBoardState {
  if (!isRecord(value)) throw new UnsupportedFormalProtocolError(undefined);
  if (value.protocol === "advisory-board/formal@1") return value as unknown as FormalBoardStateV1;
  if (value.protocol === "advisory-board/formal@2") return value as unknown as FormalBoardStateV2;
  throw new UnsupportedFormalProtocolError(value.protocol);
}

export function requireKnownFormalVerdict(value: unknown): FormalBoardVerdict {
  if (!isRecord(value)) throw new UnsupportedFormalVerdictSchemaError(undefined);
  if (value.schema === "advisory-board/verdict@1") return value as unknown as FormalBoardVerdictV1;
  if (value.schema === "advisory-board/verdict@2") return value as unknown as FormalBoardVerdictV2;
  throw new UnsupportedFormalVerdictSchemaError(value.schema);
}

export function dispatchFormalState<T>(
  value: unknown,
  handlers: {
    v1: (state: FormalBoardStateV1) => T;
    v2: (state: FormalBoardStateV2) => T;
  }
): T {
  const state = requireKnownFormalState(value);
  return state.protocol === "advisory-board/formal@1" ? handlers.v1(state) : handlers.v2(state);
}

export function dispatchFormalVerdict<T>(
  value: unknown,
  handlers: {
    v1: (verdict: FormalBoardVerdictV1) => T;
    v2: (verdict: FormalBoardVerdictV2) => T;
  }
): T {
  const verdict = requireKnownFormalVerdict(value);
  return verdict.schema === "advisory-board/verdict@1" ? handlers.v1(verdict) : handlers.v2(verdict);
}

/** A v1 view is available only when the persisted object really is v1. */
export function legacyVerdictView(value: unknown): FormalBoardVerdictV1 | null {
  return dispatchFormalVerdict(value, { v1: (verdict) => verdict, v2: () => null });
}
