import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { containsInsensitive, tokenizeQuery } from "@/lib/prisma-search";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q") || "";

    if (!query.trim()) {
      return NextResponse.json({ users: [] });
    }

    const tokens = tokenizeQuery(query);
    const cleanLower = query.trim().toLowerCase();

    const users = await prisma.user.findMany({
      where: {
        isBanned: false,
        AND: tokens.map((token) => ({
          OR: [
            { username: containsInsensitive(token) },
            { grade: containsInsensitive(token) },
            { bio: containsInsensitive(token) },
          ],
        })),
      },
      select: {
        id: true,
        username: true,
        grade: true,
        avatarUrl: true,
        bio: true,
        role: true,
        createdAt: true,
        _count: {
          select: {
            resources: true,
            comments: true,
          },
        },
      },
      take: 25,
    });

    // Prioritize exact & prefix username matches cleanly
    const sorted = users
      .sort((a, b) => {
        const aName = a.username.toLowerCase();
        const bName = b.username.toLowerCase();
        const aExact = aName === cleanLower ? 0 : aName.startsWith(cleanLower) ? 1 : 2;
        const bExact = bName === cleanLower ? 0 : bName.startsWith(cleanLower) ? 1 : 2;
        return aExact - bExact || b._count.resources - a._count.resources;
      })
      .slice(0, 15);

    return NextResponse.json({ users: sorted });
  } catch (error) {
    console.error("Search users error:", error);
    return NextResponse.json({ error: "Failed to search users" }, { status: 500 });
  }
}
