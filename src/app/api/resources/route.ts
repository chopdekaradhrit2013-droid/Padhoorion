import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUserFromRequest } from "@/lib/server-auth";
import { containsInsensitive, tokenizeQuery } from "@/lib/prisma-search";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const grade = searchParams.get("grade");
    const category = searchParams.get("category");
    const subject = searchParams.get("subject");
    const search = searchParams.get("search");
    const authorId = searchParams.get("authorId");
    const sortBy = searchParams.get("sortBy") || "newest"; // "newest", "likes", "downloads"
    const limit = Math.min(Math.max(parseInt(searchParams.get("limit") || "50", 10) || 50, 1), 100);

    const where: any = {};
    const viewer = await getAuthUserFromRequest();
    const isOwnMyUploads = Boolean(authorId && viewer && viewer.id === authorId);
    const requestedModStatus = searchParams.get("moderationStatus");

    if (viewer?.role === "ADMIN" && requestedModStatus === "all") {
      // Admin viewing all moderation statuses
    } else if (viewer?.role === "ADMIN" && requestedModStatus === "PENDING_ADMIN_REVIEW") {
      where.moderationStatus = "PENDING_ADMIN_REVIEW";
    } else if (!isOwnMyUploads) {
      where.moderationStatus = "APPROVED";
    }

    if (grade && grade !== "all") {
      where.grade = grade;
    }

    if (category && category !== "all") {
      where.category = category;
    }

    if (subject && subject !== "all") {
      where.subject = subject;
    }

    if (authorId) {
      where.authorId = authorId;
    }

    if (search && search.trim()) {
      const tokens = tokenizeQuery(search);
      where.AND = tokens.map((token) => ({
        OR: [
          { title: containsInsensitive(token) },
          { description: containsInsensitive(token) },
          { topic: containsInsensitive(token) },
          { chapter: containsInsensitive(token) },
          { subject: containsInsensitive(token) },
          { grade: containsInsensitive(token) },
          { category: containsInsensitive(token) },
          { tags: containsInsensitive(token) },
          { fileName: containsInsensitive(token) },
          { author: { username: containsInsensitive(token) } },
        ],
      }));
    }

    let orderBy: any = { createdAt: "desc" };
    if (sortBy === "downloads") {
      orderBy = { downloadsCount: "desc" };
    } else if (sortBy === "likes") {
      orderBy = { likes: { _count: "desc" } };
    }

    const resources = await prisma.resource.findMany({
      where,
      orderBy,
      take: limit,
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
        tags: true,
        moderationStatus: true,
        aiFlagReason: true,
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
            bookmarks: true,
            comments: true,
          },
        },
      },
    });

    const currentUser = await getAuthUserFromRequest();
    const resourceIds = resources.map((r) => r.id);

    let likedSet = new Set<string>();
    let bookmarkedSet = new Set<string>();

    if (currentUser && resourceIds.length > 0) {
      const [likes, bookmarks] = await Promise.all([
        prisma.like.findMany({
          where: { userId: currentUser.id, resourceId: { in: resourceIds } },
          select: { resourceId: true },
        }),
        prisma.bookmark.findMany({
          where: { userId: currentUser.id, resourceId: { in: resourceIds } },
          select: { resourceId: true },
        }),
      ]);
      likedSet = new Set(likes.map((l) => l.resourceId));
      bookmarkedSet = new Set(bookmarks.map((b) => b.resourceId));
    }

    const enrichedResources = resources.map((r) => ({
      ...r,
      isLiked: likedSet.has(r.id),
      isBookmarked: bookmarkedSet.has(r.id),
    }));

    return NextResponse.json({ resources: enrichedResources });
  } catch (error) {
    console.error("List resources error:", error);
    return NextResponse.json({ error: "Failed to fetch resources" }, { status: 500 });
  }
}
