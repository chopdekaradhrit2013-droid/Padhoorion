import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUserFromRequest, unauthorizedResponse, forbiddenResponse } from "@/lib/server-auth";
import { GRADES, SUBJECTS, isSubjectValidForGrade } from "@/lib/constants";
import { containsInsensitive, tokenizeQuery } from "@/lib/prisma-search";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const currentUser = await getAuthUserFromRequest();
    const { searchParams } = new URL(request.url);
    const grade = searchParams.get("grade");
    const subject = searchParams.get("subject");
    const status = searchParams.get("status"); // "OPEN" | "FULFILLED" | "all"
    const search = searchParams.get("search") || "";

    const where: any = {};
    if (grade && grade !== "all") where.grade = grade;
    if (subject && subject !== "all") where.subject = subject;
    if (status && status !== "all") where.status = status;
    if (search.trim()) {
      const tokens = tokenizeQuery(search);
      where.AND = tokens.map((token) => ({
        OR: [
          { title: containsInsensitive(token) },
          { description: containsInsensitive(token) },
          { chapter: containsInsensitive(token) },
          { subject: containsInsensitive(token) },
          { grade: containsInsensitive(token) },
          { author: { username: containsInsensitive(token) } },
        ],
      }));
    }

    const requests = await prisma.noteRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        author: {
          select: {
            id: true,
            username: true,
            grade: true,
            avatarUrl: true,
            role: true,
          },
        },
        responses: {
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
    });

    // Resolve linked resources referenced on fulfilled requests or replies
    const linkedIds = Array.from(
      new Set(
        requests.flatMap((req) => [
          ...(req.fulfilledNoteId ? [req.fulfilledNoteId] : []),
          ...req.responses.map((r) => r.resourceId).filter((id): id is string => Boolean(id)),
        ])
      )
    );

    const linkedResources =
      linkedIds.length > 0
        ? await prisma.resource.findMany({
            where: { id: { in: linkedIds } },
            select: {
              id: true,
              title: true,
              grade: true,
              subject: true,
              category: true,
              fileName: true,
            },
          })
        : [];
    const resourceMap = new Map(linkedResources.map((res) => [res.id, res]));

    const enrichedRequests = requests.map((req) => ({
      ...req,
      fulfilledNote: req.fulfilledNoteId ? resourceMap.get(req.fulfilledNoteId) || null : null,
      responses: req.responses.map((resp) => {
        const { helpfulVotes, ...restResp } = resp;
        return {
          ...restResp,
          helpfulVotesCount: helpfulVotes.filter((v) => v.userId !== resp.authorId).length,
          hasVotedHelpful: currentUser ? helpfulVotes.some((v) => v.userId === currentUser.id) : false,
          linkedResource: resp.resourceId ? resourceMap.get(resp.resourceId) || null : null,
        };
      }),
    }));

    return NextResponse.json({ requests: enrichedRequests });
  } catch (error) {
    console.error("Fetch note requests error:", error);
    return NextResponse.json({ error: "Failed to fetch note requests" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) return unauthorizedResponse();

    const body = await request.json();
    const { title, description, grade, subject, chapter } = body;

    if (!title || !title.trim()) {
      return NextResponse.json({ error: "Title is required for your note request." }, { status: 400 });
    }

    if (!grade || !GRADES.includes(grade)) {
      return NextResponse.json({ error: "Please select a valid school grade." }, { status: 400 });
    }

    if (!subject || !SUBJECTS.includes(subject)) {
      return NextResponse.json({ error: "Please select a valid subject." }, { status: 400 });
    }

    if (!isSubjectValidForGrade(subject, grade)) {
      return NextResponse.json(
        { error: `${subject} is only available for 9th Grade and 10th Grade.` },
        { status: 400 }
      );
    }

    const noteRequest = await prisma.noteRequest.create({
      data: {
        title: title.trim(),
        description: description?.trim() || null,
        grade,
        subject,
        chapter: chapter?.trim() || null,
        authorId: user.id,
        status: "OPEN",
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
        responses: true,
      },
    });

    return NextResponse.json({
      message: "Note request posted to community! Classmates will be able to share their notes.",
      request: noteRequest,
    }, { status: 201 });
  } catch (error) {
    console.error("Create note request error:", error);
    return NextResponse.json({ error: "Failed to create note request" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) return unauthorizedResponse();

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Request ID is required." }, { status: 400 });
    }

    const noteRequest = await prisma.noteRequest.findUnique({
      where: { id },
    });

    if (!noteRequest) {
      return NextResponse.json({ error: "Note request not found." }, { status: 404 });
    }

    if (noteRequest.authorId !== user.id && user.role !== "ADMIN") {
      return forbiddenResponse("You do not have permission to delete this note request.");
    }

    await prisma.noteRequest.delete({
      where: { id },
    });

    return NextResponse.json({ message: "Note request deleted successfully." });
  } catch (error) {
    console.error("Delete note request error:", error);
    return NextResponse.json({ error: "Failed to delete note request" }, { status: 500 });
  }
}

