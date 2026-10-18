import { updateLocalSession } from "@/lib/local-auth/middleware";
import { NextResponse, type NextRequest } from "next/server";
import {
  evaluateLocalActorRequest,
  isLoopbackHost,
  localActorOperationForRequest,
} from "@/lib/local-auth/local-actor-guard";
import { localActorError, setLocalActorCookie } from "@/lib/local-auth/local-actor-next";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!isLoopbackHost(request.headers.get("host"))) {
    return NextResponse.json({ error: "Panely is available only on the local loopback interface." }, { status: 403 });
  }

  if (pathname.startsWith("/api/advisory")) {
    const decision = evaluateLocalActorRequest(request, localActorOperationForRequest(request));
    if (!decision.allowed) return localActorError(decision);
  }
  const { user, response } = await updateLocalSession(request);

  // Already logged in: skip login page
  if ((pathname === "/login" || pathname.startsWith("/auth/signin")) && user) {
    const next = request.nextUrl.searchParams.get("next") ?? "/advisory";
    const url = request.nextUrl.clone();
    url.pathname = next;
    url.searchParams.delete("next");
    return NextResponse.redirect(url);
  }

  return setLocalActorCookie(response);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
