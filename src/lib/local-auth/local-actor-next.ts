import { NextResponse } from "next/server";
import {
  LOCAL_ACTOR_COOKIE,
  localActorCookieValue,
  type LocalActorDecision,
} from "./local-actor-guard.ts";

export function localActorError(decision: LocalActorDecision) {
  return NextResponse.json({ error: decision.message, code: decision.code }, { status: decision.status });
}

export function setLocalActorCookie(response: NextResponse) {
  response.cookies.set({
    name: LOCAL_ACTOR_COOKIE,
    value: localActorCookieValue(),
    httpOnly: true,
    sameSite: "strict",
    secure: false,
    path: "/",
  });
  return response;
}
