import { NextResponse } from "next/server";
import { getAuthUserFromRequest } from "@/lib/server-auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) {
      return NextResponse.json({ ok: false, authenticated: false });
    }

    const now = new Date();
    await prisma.user.update({
      where: { id: user.id },
      data: { lastActiveAt: now },
    });

    return NextResponse.json({
      ok: true,
      authenticated: true,
      lastActiveAt: now.toISOString(),
    });
  } catch (error) {
    console.error("Heartbeat error:", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
