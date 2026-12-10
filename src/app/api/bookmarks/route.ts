import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUserFromRequest, unauthorizedResponse } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) {
      return unauthorizedResponse();
    }

    const bookmarks = await prisma.bookmark.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        resource: {
          select: {
            id: true,
            title: true,
            description: true,
            grade: true,
            category: true,
            subject: true,
            chapter: true,
            topic: true,
            fileName: true,
            fileType: true,
            fileSize: true,
            viewsCount: true,
            downloadsCount: true,
            createdAt: true,
            authorGradeAtPublish: true,
            author: {
              select: {
                id: true,
                username: true,
                grade: true,
                avatarUrl: true,
              },
            },
            _count: {
              select: {
                likes: true,
                comments: true,
                bookmarks: true,
              },
            },
          },
        },
      },
    });

    const resourceIds = bookmarks.map((b) => b.resource.id);
    const likedRows =
      resourceIds.length > 0
        ? await prisma.like.findMany({
            where: { userId: user.id, resourceId: { in: resourceIds } },
            select: { resourceId: true },
          })
        : [];
    const likedSet = new Set(likedRows.map((l) => l.resourceId));

    const resources = bookmarks.map((b) => ({
      ...b.resource,
      isLiked: likedSet.has(b.resource.id),
      isBookmarked: true,
    }));

    return NextResponse.json({ resources });
  } catch (error) {
    console.error("Fetch bookmarks error:", error);
    return NextResponse.json({ error: "Failed to fetch bookmarks" }, { status: 500 });
  }
}
