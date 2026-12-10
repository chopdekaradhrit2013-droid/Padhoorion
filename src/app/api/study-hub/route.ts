import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUserFromRequest, unauthorizedResponse, forbiddenResponse } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) return unauthorizedResponse();

    const [exams, tasks] = await Promise.all([
      prisma.personalExam.findMany({
        where: { userId: user.id },
        orderBy: { examDate: "asc" },
      }),
      prisma.revisionTask.findMany({
        where: { userId: user.id },
        orderBy: [{ isDone: "asc" }, { createdAt: "desc" }],
      }),
    ]);

    return NextResponse.json({ exams, tasks });
  } catch (error) {
    console.error("Fetch study hub error:", error);
    return NextResponse.json({ error: "Failed to load personal study hub." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) return unauthorizedResponse();

    const body = await request.json().catch(() => null);
    const kind = body?.kind;
    const title = String(body?.title || "").trim();
    const subject = String(body?.subject || "General").trim();

    if (!title) {
      return NextResponse.json({ error: "Title cannot be empty." }, { status: 400 });
    }

    if (kind === "exam") {
      const rawDate = String(body?.examDate || "").trim();
      const parsedDate = new Date(rawDate);
      if (!rawDate || Number.isNaN(parsedDate.getTime())) {
        return NextResponse.json({ error: "Please provide a valid exam date." }, { status: 400 });
      }

      const exam = await prisma.personalExam.create({
        data: {
          userId: user.id,
          title,
          subject,
          examDate: parsedDate,
        },
      });
      return NextResponse.json({ exam }, { status: 201 });
    }

    if (kind === "task") {
      const task = await prisma.revisionTask.create({
        data: {
          userId: user.id,
          title,
          subject,
          isDone: false,
        },
      });
      return NextResponse.json({ task }, { status: 201 });
    }

    return NextResponse.json({ error: "Invalid study item type." }, { status: 400 });
  } catch (error) {
    console.error("Create study hub item error:", error);
    return NextResponse.json({ error: "Failed to save study item." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) return unauthorizedResponse();

    const body = await request.json().catch(() => null);
    const id = String(body?.id || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Task ID is required." }, { status: 400 });
    }

    const existing = await prisma.revisionTask.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Revision task not found." }, { status: 404 });
    }
    if (existing.userId !== user.id) {
      return forbiddenResponse("You can only update your own revision checklist.");
    }

    const updated = await prisma.revisionTask.update({
      where: { id },
      data: {
        isDone: typeof body?.isDone === "boolean" ? body.isDone : !existing.isDone,
      },
    });

    return NextResponse.json({ task: updated });
  } catch (error) {
    console.error("Update study task error:", error);
    return NextResponse.json({ error: "Failed to update task." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) return unauthorizedResponse();

    const { searchParams } = new URL(request.url);
    const kind = searchParams.get("kind");
    const id = searchParams.get("id");

    if (!id || !kind) {
      return NextResponse.json({ error: "Both kind and id are required." }, { status: 400 });
    }

    if (kind === "exam") {
      const existing = await prisma.personalExam.findUnique({ where: { id } });
      if (!existing) return NextResponse.json({ error: "Exam not found." }, { status: 404 });
      if (existing.userId !== user.id) return forbiddenResponse("Not allowed.");
      await prisma.personalExam.delete({ where: { id } });
      return NextResponse.json({ message: "Exam deleted." });
    }

    if (kind === "task") {
      const existing = await prisma.revisionTask.findUnique({ where: { id } });
      if (!existing) return NextResponse.json({ error: "Task not found." }, { status: 404 });
      if (existing.userId !== user.id) return forbiddenResponse("Not allowed.");
      await prisma.revisionTask.delete({ where: { id } });
      return NextResponse.json({ message: "Task deleted." });
    }

    return NextResponse.json({ error: "Invalid kind." }, { status: 400 });
  } catch (error) {
    console.error("Delete study item error:", error);
    return NextResponse.json({ error: "Failed to delete item." }, { status: 500 });
  }
}
