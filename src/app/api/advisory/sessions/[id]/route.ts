import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/local-user";
import { evaluateSessionAccess } from "@/lib/advisory/session-access";
import {
  getAdvisorySession,
  saveAdvisorySession,
} from "@/lib/advisory-session-store";

const PATCHABLE_FIELDS = new Set(["title", "paused"]);

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();

    const { id } = await params;
    const session = getAdvisorySession(id);
    if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });

    const access = evaluateSessionAccess(session, user.id, "read");
    if (!access.allowed) return NextResponse.json({ error: access.message, code: access.code }, { status: access.status });

    return NextResponse.json({
      session,
      access: {
        legacyOwnerless: access.legacyOwnerless,
        readOnly: access.legacyOwnerless,
        adoptionAvailable: access.legacyOwnerless,
      },
    });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();

    const { id } = await params;
    const session = getAdvisorySession(id);
    if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });

    const updates = await req.json();
    if (updates?.adoptLegacySession === true) {
      const adoption = evaluateSessionAccess(session, user.id, "adopt");
      if (!adoption.allowed) return NextResponse.json({ error: adoption.message, code: adoption.code }, { status: adoption.status });
      if (!adoption.legacyOwnerless) return NextResponse.json({ error: "Session already has an owner." }, { status: 409 });
      const updated = saveAdvisorySession({ ...session, userId: user.id });
      return NextResponse.json({ session: updated, adopted: true });
    }
    const access = evaluateSessionAccess(session, user.id, "mutate");
    if (!access.allowed) return NextResponse.json({ error: access.message, code: access.code }, { status: access.status });
    const keys = Object.keys(updates || {});
    const rejected = keys.filter((key) => !PATCHABLE_FIELDS.has(key));
    if (rejected.length) {
      return NextResponse.json({ error: "One or more session fields are not client-mutable.", fields: rejected }, { status: 400 });
    }
    const safeUpdates = Object.fromEntries(keys.map((key) => [key, updates[key]]));
    const updated = saveAdvisorySession({ ...session, ...safeUpdates });
    return NextResponse.json({ session: updated });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
