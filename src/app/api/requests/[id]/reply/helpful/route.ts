import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUserFromRequest, unauthorizedResponse, forbiddenResponse } from "@/lib/server-auth";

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

    if (reply.request.authorId !== user.id && user.role !== "ADMIN") {
      return forbiddenResponse("Only the requester or an admin can mark a helpful solution.");
    }

    const nextState = !reply.isHelpfulSolution;
    const updated = await prisma.noteRequestResponse.update({
      where: { id: responseId },
      data: { isHelpfulSolution: nextState },
    });

    if (nextState && reply.authorId !== user.id) {
      await prisma.notification.create({
        data: {
          userId: reply.authorId,
          actorId: user.id,
          type: "HELPFUL",
          title: "Helpful Solution (+15 pts)",
          message: `${user.username} marked your reply as a Helpful Solution on request "${reply.request.title}"`,
          link: "/requests",
          isRead: false,
        },
      });
    }

    return NextResponse.json({
      id: updated.id,
      isHelpfulSolution: updated.isHelpfulSolution,
    });
  } catch (error) {
    console.error("Toggle helpful request reply error:", error);
    return NextResponse.json({ error: "Failed to update helpful status" }, { status: 500 });
  }
}
