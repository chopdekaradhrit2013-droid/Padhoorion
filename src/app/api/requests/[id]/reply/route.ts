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
    if (!user) return unauthorizedResponse();

    const requestId = params.id;
    const body = await request.json();
    const { content, resourceId } = body;

    if (!content || !content.trim()) {
      return NextResponse.json({ error: "Reply content cannot be empty." }, { status: 400 });
    }

    const noteRequest = await prisma.noteRequest.findUnique({
      where: { id: requestId },
      select: { id: true, authorId: true, title: true },
    });

    if (!noteRequest) {
      return NextResponse.json({ error: "Note request not found." }, { status: 404 });
    }

    const reply = await prisma.noteRequestResponse.create({
      data: {
        requestId,
        authorId: user.id,
        content: content.trim(),
        resourceId: resourceId || null,
      },
      include: {
        author: {
          select: {
            id: true,
            username: true,
            grade: true,
            avatarUrl: true,
          },
        },
      },
    });

    // Notify author if someone replied to their request
    if (noteRequest.authorId !== user.id) {
      await prisma.notification.create({
        data: {
          userId: noteRequest.authorId,
          actorId: user.id,
          type: "REPLY",
          title: "Classmate Replied to Your Note Request",
          message: `${user.username} answered your request: "${noteRequest.title}"`,
          link: "/requests",
          isRead: false,
        },
      });
    }

    return NextResponse.json({
      message: "Reply posted successfully!",
      reply,
    });
  } catch (error) {
    console.error("Reply to request error:", error);
    return NextResponse.json({ error: "Failed to post reply" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) return unauthorizedResponse();

    const { searchParams } = new URL(request.url);
    const replyId = searchParams.get("replyId");

    if (!replyId) {
      return NextResponse.json({ error: "Reply ID is required." }, { status: 400 });
    }

    const reply = await prisma.noteRequestResponse.findUnique({
      where: { id: replyId },
    });

    if (!reply || reply.requestId !== params.id) {
      return NextResponse.json({ error: "Reply not found." }, { status: 404 });
    }

    if (reply.authorId !== user.id && user.role !== "ADMIN") {
      return forbiddenResponse("You do not have permission to delete this reply.");
    }

    await prisma.noteRequestResponse.delete({
      where: { id: replyId },
    });

    return NextResponse.json({ message: "Reply deleted successfully." });
  } catch (error) {
    console.error("Delete request reply error:", error);
    return NextResponse.json({ error: "Failed to delete reply" }, { status: 500 });
  }
}

