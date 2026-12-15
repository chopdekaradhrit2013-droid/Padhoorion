import { NextResponse } from "next/server";
import { COOKIE_NAME } from "@/lib/auth";
import { getAuthUserFromRequest } from "@/lib/server-auth";
import { prisma } from "@/lib/prisma";

export async function POST() {
  try {
    const user = await getAuthUserFromRequest();
    if (user) {
      await prisma.user.update({
        where: { id: user.id },
        data: { lastActiveAt: null },
      });
    }
  } catch (err) {
    console.error("Logout activity clear error:", err);
  }

  const response = NextResponse.json({ message: "Logged out successfully" });
  response.cookies.delete(COOKIE_NAME);
  return response;
}

