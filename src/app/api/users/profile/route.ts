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
    const username = searchParams.get("username");

    if (!username) {
      return NextResponse.json({ error: "Username query required" }, { status: 400 });
    }

    const cleanTarget = username.trim().toLowerCase();
    const candidates = await prisma.user.findMany({
      select: { id: true, username: true },
    });
    const matchedUser = candidates.find(
      (u) => u.username.toLowerCase() === cleanTarget
    );

    const user = matchedUser
      ? await prisma.user.findUnique({
          where: { id: matchedUser.id },
          select: {
        id: true,
        username: true,
        grade: true,
        role: true,
        avatarUrl: true,
        bio: true,
        favouriteSubject: true,
        createdAt: true,
        isVerified: true,
        _count: {
          select: {
            resources: true,
            comments: true,
            likes: true,
            bookmarks: true,
            requestResponses: true,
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
        resources: {
          where: { moderationStatus: "APPROVED" },
          orderBy: { createdAt: "desc" },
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
            viewsCount: true,
            downloadsCount: true,
            createdAt: true,
            authorGradeAtPublish: true,
            _count: {
              select: {
                likes: true,
                comments: true,
              },
            },
          },
        },
        activities: {
          orderBy: { createdAt: "desc" },
          take: 15,
          select: {
            id: true,
            type: true,
            title: true,
            description: true,
            gradeAtTime: true,
            createdAt: true,
          },
        },
      },
    }) : null;

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const resourceStats = extractResourceBadgeStats(user.resources);
    const { uploadsCount, downloadsCount, likesCount } = resourceStats;
    const commentsCount = user._count.comments;
    const helpfulCount = (user.comments?.length || 0) + (user.requestResponses?.length || 0);
    const bookmarksCount = user._count.bookmarks;
    const requestRepliesCount = user._count.requestResponses;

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

    return NextResponse.json({
      user: {
        ...user,
        resources: user.resources.slice(0, 20),
        points,
        downloadsCount,
        likesCount,
        helpfulCount,
        badges,
      },
    });
  } catch (error) {
    console.error("Get profile error:", error);
    return NextResponse.json({ error: "Failed to fetch profile" }, { status: 500 });
  }
}
