import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUserFromRequest, unauthorizedResponse, forbiddenResponse } from "@/lib/server-auth";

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

    if (comment.resource.authorId !== user.id && user.role !== "ADMIN") {
      return forbiddenResponse("Only the note author or an admin can mark a helpful solution.");
    }

    const nextState = !comment.isHelpfulSolution;
    const updated = await prisma.comment.update({
      where: { id: commentId },
      data: { isHelpfulSolution: nextState },
    });

    if (nextState && comment.authorId !== user.id) {
      await prisma.notification.create({
        data: {
          userId: comment.authorId,
          actorId: user.id,
          type: "HELPFUL",
          title: "Helpful Solution (+15 pts)",
          message: `${user.username} marked your comment as a Helpful Solution on "${comment.resource.title}"`,
          link: `/resource/${comment.resource.id}`,
          isRead: false,
        },
      });
    }

    return NextResponse.json({
      id: updated.id,
      isHelpfulSolution: updated.isHelpfulSolution,
    });
  } catch (error) {
    console.error("Toggle helpful comment error:", error);
    return NextResponse.json({ error: "Failed to update helpful solution status" }, { status: 500 });
  }
}
