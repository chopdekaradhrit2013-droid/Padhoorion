import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUserFromRequest, unauthorizedResponse, forbiddenResponse } from "@/lib/server-auth";
import { GRADES, CATEGORIES, SUBJECTS, isSubjectValidForGrade } from "@/lib/constants";
import fs from "fs/promises";
import path from "path";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const currentUser = await getAuthUserFromRequest();

    const resource = await prisma.resource.findUnique({
      where: { id },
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
        authorId: true,
        authorGradeAtPublish: true,
        viewsCount: true,
        downloadsCount: true,
        createdAt: true,
        updatedAt: true,
        author: {
          select: {
            id: true,
            username: true,
            grade: true,
            avatarUrl: true,
            bio: true,
            role: true,
            createdAt: true,
          },
        },
        comments: {
          where: { parentId: null }, // Fetch root comments
          orderBy: { createdAt: "asc" },
          include: {
            author: {
              select: {
                id: true,
                username: true,
                grade: true,
                avatarUrl: true,
              },
            },
            helpfulVotes: {
              select: { userId: true },
            },
            replies: {
              orderBy: { createdAt: "asc" },
              include: {
                author: {
                  select: {
                    id: true,
                    username: true,
                    grade: true,
                    avatarUrl: true,
                  },
                },
                helpfulVotes: {
                  select: { userId: true },
                },
              },
            },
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

    if (!resource) {
      return NextResponse.json({ error: "Resource not found" }, { status: 404 });
    }

    if (
      resource.moderationStatus !== "APPROVED" &&
      (!currentUser || (currentUser.id !== resource.authorId && currentUser.role !== "ADMIN"))
    ) {
      return forbiddenResponse("This upload is currently pending admin review.");
    }

    // Increment view count asynchronously
    await prisma.resource.update({
      where: { id },
      data: { viewsCount: { increment: 1 } },
    });

    // Check if current user has liked or bookmarked
    let isLiked = false;
    let isBookmarked = false;

    if (currentUser) {
      const [like, bookmark] = await Promise.all([
        prisma.like.findUnique({
          where: {
            userId_resourceId: {
              userId: currentUser.id,
              resourceId: id,
            },
          },
        }),
        prisma.bookmark.findUnique({
          where: {
            userId_resourceId: {
              userId: currentUser.id,
              resourceId: id,
            },
          },
        }),
      ]);

      isLiked = !!like;
      isBookmarked = !!bookmark;
    }

    const formattedComments = resource.comments.map((comment) => {
      const { helpfulVotes, replies, ...restComment } = comment;
      return {
        ...restComment,
        helpfulVotesCount: helpfulVotes.filter((v) => v.userId !== comment.authorId).length,
        hasVotedHelpful: currentUser ? helpfulVotes.some((v) => v.userId === currentUser.id) : false,
        replies: replies.map((reply) => {
          const { helpfulVotes: replyVotes, ...restReply } = reply;
          return {
            ...restReply,
            helpfulVotesCount: replyVotes.filter((v) => v.userId !== reply.authorId).length,
            hasVotedHelpful: currentUser ? replyVotes.some((v) => v.userId === currentUser.id) : false,
          };
        }),
      };
    });

    return NextResponse.json({
      resource: {
        ...resource,
        comments: formattedComments,
        fileUrl: `/api/resources/${resource.id}/file`,
      },
      isLiked,
      isBookmarked,
    });
  } catch (error) {
    console.error("Fetch resource error:", error);
    return NextResponse.json({ error: "Failed to fetch resource" }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) {
      return unauthorizedResponse();
    }

    const { id } = params;
    const existing = await prisma.resource.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Resource not found" }, { status: 404 });
    }

    if (existing.authorId !== user.id && user.role !== "ADMIN") {
      return forbiddenResponse("You can only edit notes you uploaded.");
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }

    const title = String(body.title ?? existing.title).trim();
    const description = String(body.description ?? existing.description).trim();
    const grade = String(body.grade ?? existing.grade).trim();
    const category = String(body.category ?? existing.category).trim();
    const subject = String(body.subject ?? existing.subject).trim();
    const chapter = String(body.chapter ?? existing.chapter).trim();
    const topic = String(body.topic ?? existing.topic).trim();
    const tags = String(body.tags ?? existing.tags).trim();

    if (!title || !description || !grade || !category || !subject || !chapter || !topic) {
      return NextResponse.json(
        { error: "All required note metadata fields must stay filled." },
        { status: 400 }
      );
    }

    if (!GRADES.includes(grade as any)) {
      return NextResponse.json({ error: "Invalid grade selected." }, { status: 400 });
    }

    const validCategoryNames = CATEGORIES.map((c) => c.name);
    if (!validCategoryNames.includes(category as any)) {
      return NextResponse.json({ error: "Invalid category selected." }, { status: 400 });
    }

    if (!SUBJECTS.includes(subject as any)) {
      return NextResponse.json({ error: "Invalid subject selected." }, { status: 400 });
    }

    if (!isSubjectValidForGrade(subject, grade)) {
      return NextResponse.json(
        { error: `${subject} is only available for 9th Grade and 10th Grade.` },
        { status: 400 }
      );
    }

    const updated = await prisma.resource.update({
      where: { id },
      data: {
        title,
        description,
        grade,
        category,
        subject,
        chapter,
        topic,
        tags,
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

    return NextResponse.json({
      message: "Resource details updated successfully!",
      resource: {
        ...updated,
        fileUrl: `/api/resources/${updated.id}/file`,
      },
    });
  } catch (error) {
    console.error("Update resource error:", error);
    return NextResponse.json({ error: "Failed to update resource" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) {
      return unauthorizedResponse();
    }

    const { id } = params;

    const resource = await prisma.resource.findUnique({
      where: { id },
    });

    if (!resource) {
      return NextResponse.json({ error: "Resource not found" }, { status: 404 });
    }

    // Only author or admin can delete
    if (resource.authorId !== user.id && user.role !== "ADMIN") {
      return forbiddenResponse("You do not have permission to delete this resource.");
    }

    // Delete file if on disk
    if (resource.fileUrl.startsWith("/uploads/")) {
      const filePath = path.join(process.cwd(), "public", resource.fileUrl);
      try {
        await fs.unlink(filePath);
      } catch (e) {
        // file may already be removed or not found
      }
    }

    await prisma.activity.deleteMany({
      where: { targetId: id },
    });

    await prisma.resource.delete({
      where: { id },
    });

    return NextResponse.json({ message: "Resource deleted successfully" });
  } catch (error) {
    console.error("Delete resource error:", error);
    return NextResponse.json({ error: "Failed to delete resource" }, { status: 500 });
  }
}
