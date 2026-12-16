import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  computeStudentBadges,
  PEER_VERIFIED_TOPPER_MIN_LIKES_PER_POST,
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
        createdAt: true,
        isVerified: true,
        _count: {
          select: {
            resources: true,
            comments: true,
            likes: true,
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

    let downloadsCount = 0;
    let likesCount = 0;
    let postsWithTenPlusLikes = 0;
    let mathUploads = 0;
    let scienceUploads = 0;

    user.resources.forEach((r) => {
      const postLikes = r._count?.likes || 0;
      downloadsCount += r.downloadsCount || 0;
      likesCount += postLikes;
      if (postLikes >= PEER_VERIFIED_TOPPER_MIN_LIKES_PER_POST) {
        postsWithTenPlusLikes++;
      }
      if (r.subject === "Maths" || r.subject === "Mathematics") mathUploads++;
      if (["Physics", "Chemistry", "Biology", "Science"].includes(r.subject)) scienceUploads++;
    });

    const uploadsCount = user.resources.length;
    const commentsCount = user._count.comments;
    const helpfulCount = (user.comments?.length || 0) + (user.requestResponses?.length || 0);
    const points =
      uploadsCount * 25 +
      helpfulCount * 15 +
      downloadsCount * 5 +
      likesCount * 10 +
      commentsCount * 3;

    const badges = computeStudentBadges({
      uploadsCount,
      mathUploads,
      scienceUploads,
      downloadsCount,
      likesCount,
      postsWithTenPlusLikes,
      commentsCount,
      helpfulCount,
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
