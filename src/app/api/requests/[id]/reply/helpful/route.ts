import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUserFromRequest, unauthorizedResponse, forbiddenResponse } from "@/lib/server-auth";
import { HELPFUL_VOTES_REQUIRED } from "@/lib/badges";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) {
      return unauthorizedResponse();
    }

    const body = await request.json().catch(() => null);
    const responseId = String(body?.responseId || "").trim();
    if (!responseId) {
      return NextResponse.json({ error: "Reply ID is required" }, { status: 400 });
    }

    const reply = await prisma.noteRequestResponse.findUnique({
      where: { id: responseId },
      include: {
        request: {
          select: {
            id: true,
            title: true,
            authorId: true,
          },
        },
      },
    });

    if (!reply || reply.requestId !== params.id) {
      return NextResponse.json({ error: "Request reply not found" }, { status: 404 });
    }

    if (reply.authorId === user.id) {
      return forbiddenResponse("You cannot mark your own reply as helpful.");
    }

    const existingVote = await prisma.requestReplyHelpfulVote.findUnique({
      where: {
        userId_responseId: {
          userId: user.id,
          responseId,
        },
      },
    });

    let voted = false;
    if (existingVote) {
      await prisma.requestReplyHelpfulVote.delete({ where: { id: existingVote.id } });
      voted = false;
    } else {
      await prisma.requestReplyHelpfulVote.create({
        data: {
          userId: user.id,
          responseId,
        },
      });
      voted = true;
    }

    const helpfulVotesCount = await prisma.requestReplyHelpfulVote.count({
      where: {
        responseId,
        userId: { not: reply.authorId },
      },
    });

    const nextIsHelpfulSolution = helpfulVotesCount >= HELPFUL_VOTES_REQUIRED;

    const updated = await prisma.noteRequestResponse.update({
      where: { id: responseId },
      data: { isHelpfulSolution: nextIsHelpfulSolution },
    });

    if (!reply.isHelpfulSolution && nextIsHelpfulSolution) {
      await prisma.notification.create({
        data: {
          userId: reply.authorId,
          actorId: user.id,
          type: "HELPFUL",
          title: "Helpful Solution Badge Unlocked! (+15 pts)",
          message: `${HELPFUL_VOTES_REQUIRED} classmates marked your reply as helpful on request "${reply.request.title}"!`,
          link: "/requests",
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
    console.error("Toggle helpful request reply error:", error);
    return NextResponse.json({ error: "Failed to update helpful status" }, { status: 500 });
  }
}
