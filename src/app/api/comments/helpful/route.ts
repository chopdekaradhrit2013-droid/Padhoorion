import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUserFromRequest, unauthorizedResponse, forbiddenResponse } from "@/lib/server-auth";
import { HELPFUL_VOTES_REQUIRED } from "@/lib/badges";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) {
      return unauthorizedResponse();
    }

    const body = await request.json().catch(() => null);
    const commentId = String(body?.commentId || "").trim();
    if (!commentId) {
      return NextResponse.json({ error: "Comment ID is required" }, { status: 400 });
    }

    const comment = await prisma.comment.findUnique({
      where: { id: commentId },
      include: {
        resource: {
          select: {
            id: true,
            title: true,
            authorId: true,
          },
        },
      },
    });

    if (!comment) {
      return NextResponse.json({ error: "Comment not found" }, { status: 404 });
    }

    if (comment.authorId === user.id) {
      return forbiddenResponse("You cannot mark your own comment as helpful.");
    }

    const existingVote = await prisma.commentHelpfulVote.findUnique({
      where: {
        userId_commentId: {
          userId: user.id,
          commentId,
        },
      },
    });

    let voted = false;
    if (existingVote) {
      await prisma.commentHelpfulVote.delete({ where: { id: existingVote.id } });
      voted = false;
    } else {
      await prisma.commentHelpfulVote.create({
        data: {
          userId: user.id,
          commentId,
        },
      });
      voted = true;
    }

    const helpfulVotesCount = await prisma.commentHelpfulVote.count({
      where: {
        commentId,
        userId: { not: comment.authorId },
      },
    });

    const nextIsHelpfulSolution = helpfulVotesCount >= HELPFUL_VOTES_REQUIRED;

    const updated = await prisma.comment.update({
      where: { id: commentId },
      data: { isHelpfulSolution: nextIsHelpfulSolution },
    });

    if (!comment.isHelpfulSolution && nextIsHelpfulSolution) {
      await prisma.notification.create({
        data: {
          userId: comment.authorId,
          actorId: user.id,
          type: "HELPFUL",
          title: "Helpful Solution Badge Unlocked! (+15 pts)",
          message: `${HELPFUL_VOTES_REQUIRED} classmates marked your comment as helpful on "${comment.resource.title}"!`,
          link: `/resource/${comment.resource.id}`,
          isRead: false,
        },
      });
    }

    return NextResponse.json({
      id: updated.id,
      voted,
      helpfulVotesCount,
      isHelpfulSolution: updated.isHelpfulSolution,
      threshold: HELPFUL_VOTES_REQUIRED,
    });
  } catch (error) {
    console.error("Toggle helpful comment error:", error);
    return NextResponse.json({ error: "Failed to update helpful solution status" }, { status: 500 });
  }
}
