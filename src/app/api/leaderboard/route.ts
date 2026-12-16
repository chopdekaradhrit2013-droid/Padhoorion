import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  computeStudentBadges,
  extractResourceBadgeStats,
} from "@/lib/badges";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const grade = searchParams.get("grade");

    const where: any = { isBanned: false };
    if (grade && grade !== "all") {
      where.grade = grade;
    }

    const users = await prisma.user.findMany({
      where,
      select: {
        id: true,
        username: true,
        grade: true,
        avatarUrl: true,
        role: true,
        createdAt: true,
        resources: {
          where: { moderationStatus: "APPROVED" },
          select: {
            id: true,
            subject: true,
            grade: true,
            category: true,
            createdAt: true,
            downloadsCount: true,
            _count: { select: { likes: true } },
          },
        },
        comments: {
          where: { isHelpfulSolution: true },
          select: { id: true },
        },
        requestResponses: {
          where: { isHelpfulSolution: true },
          select: { id: true },
        },
        _count: {
          select: {
            resources: true,
            comments: true,
            bookmarks: true,
            requestResponses: true,
          },
        },
      },
    });

    const ranked = users.map((u) => {
      const resourceStats = extractResourceBadgeStats(u.resources);
      const { uploadsCount, downloadsCount, likesCount } = resourceStats;
      const commentsCount = u._count.comments;
      const helpfulCount = (u.comments?.length || 0) + (u.requestResponses?.length || 0);
      const bookmarksCount = u._count.bookmarks;
      const requestRepliesCount = u._count.requestResponses;

      // Scoring formula: Upload = 25 pts, Helpful Solution = 15 pts, Download = 5 pts, Like = 10 pts, Comment = 3 pts
      const points =
        uploadsCount * 25 +
        helpfulCount * 15 +
        downloadsCount * 5 +
        likesCount * 10 +
        commentsCount * 3;

      const badges = computeStudentBadges({
        ...resourceStats,
        commentsCount,
        helpfulCount,
        bookmarksCount,
        requestRepliesCount,
      });

      return {
        id: u.id,
        username: u.username,
        grade: u.grade,
        avatarUrl: u.avatarUrl,
        role: u.role,
        uploadsCount,
        downloadsCount,
        likesCount,
        commentsCount,
        helpfulCount,
        points,
        badges,
      };
    });

    // Sort descending by points
    ranked.sort((a, b) => b.points - a.points || b.uploadsCount - a.uploadsCount);

    return NextResponse.json({
      leaderboard: ranked,
      totalCount: ranked.length,
    });
  } catch (error) {
    console.error("Leaderboard error:", error);
    return NextResponse.json({ error: "Failed to generate leaderboard" }, { status: 500 });
  }
}

