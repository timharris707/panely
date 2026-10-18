import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/local-user";
import { evaluateSessionAccess } from "@/lib/advisory/session-access";
import { mutateAdvisorySession } from "@/lib/advisory-session-store";
import { continueAdvisorySession } from "@/lib/advisory/session-transitions";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await params;
    let denied: ReturnType<typeof evaluateSessionAccess> | null = null;

    const session = mutateAdvisorySession(id, (current) => {
      const access = evaluateSessionAccess(current, user.id, "mutate");
      if (!access.allowed) {
        denied = access;
        return current;
      }
      return continueAdvisorySession(current);
    });

    if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });
    const accessDenial = denied as ReturnType<typeof evaluateSessionAccess> | null;
    if (accessDenial && !accessDenial.allowed) {
      return NextResponse.json(
        { error: accessDenial.message, code: accessDenial.code },
        { status: accessDenial.status }
      );
    }
    return NextResponse.json({ session });
  } catch (error) {
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}
