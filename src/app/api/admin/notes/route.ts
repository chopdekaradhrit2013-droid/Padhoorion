import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUserFromRequest, unauthorizedResponse, forbiddenResponse } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

async function requireStrictSelfAdmin() {
  const user = await getAuthUserFromRequest();
  if (!user) return { error: unauthorizedResponse(), user: null };
  if (user.role !== "ADMIN") {
    return { error: forbiddenResponse("Administrator access required."), user: null };
  }
  if ((user as any).impersonatedBy) {
    return {
      error: forbiddenResponse("Private notes are restricted to direct admin sessions."),
      user: null,
    };
  }
  return { error: null, user };
}

export async function GET() {
  try {
    const { error, user } = await requireStrictSelfAdmin();
    if (error || !user) return error!;

    const notes = await prisma.adminNote.findMany({
      where: { adminId: user.id },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        content: true,
        isSensitive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ notes });
  } catch (err) {
    console.error("Fetch admin notes error:", err);
    return NextResponse.json({ error: "Failed to fetch private notes." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { error, user } = await requireStrictSelfAdmin();
    if (error || !user) return error!;

    const body = await request.json().catch(() => ({}));
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const content = typeof body.content === "string" ? body.content : "";
    const isSensitive = Boolean(body.isSensitive);

    if (!title) {
      return NextResponse.json({ error: "Note title is required." }, { status: 400 });
    }
    if (!content.trim()) {
      return NextResponse.json({ error: "Note content cannot be empty." }, { status: 400 });
    }

    const note = await prisma.adminNote.create({
      data: {
        adminId: user.id,
        title,
        content,
        isSensitive,
      },
      select: {
        id: true,
        title: true,
        content: true,
        isSensitive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ note, message: "Private note saved." }, { status: 201 });
  } catch (err) {
    console.error("Create admin note error:", err);
    return NextResponse.json({ error: "Failed to save private note." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const { error, user } = await requireStrictSelfAdmin();
    if (error || !user) return error!;

    const body = await request.json().catch(() => ({}));
    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json({ error: "Note ID is required." }, { status: 400 });
    }

    const existing = await prisma.adminNote.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Note not found." }, { status: 404 });
    }
    if (existing.adminId !== user.id) {
      return forbiddenResponse("You can only access your own private notes.");
    }

    const title = typeof body.title === "string" ? body.title.trim() : existing.title;
    const content = typeof body.content === "string" ? body.content : existing.content;
    const isSensitive =
      typeof body.isSensitive === "boolean" ? body.isSensitive : existing.isSensitive;

    if (!title || !content.trim()) {
      return NextResponse.json({ error: "Title and content are required." }, { status: 400 });
    }

    const note = await prisma.adminNote.update({
      where: { id },
      data: { title, content, isSensitive },
      select: {
        id: true,
        title: true,
        content: true,
        isSensitive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ note, message: "Private note updated." });
  } catch (err) {
    console.error("Update admin note error:", err);
    return NextResponse.json({ error: "Failed to update private note." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { error, user } = await requireStrictSelfAdmin();
    if (error || !user) return error!;

    const { searchParams } = new URL(request.url);
    const id = (searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Note ID is required." }, { status: 400 });
    }

    const existing = await prisma.adminNote.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Note not found." }, { status: 404 });
    }
    if (existing.adminId !== user.id) {
      return forbiddenResponse("You can only delete your own private notes.");
    }

    await prisma.adminNote.delete({ where: { id } });
    return NextResponse.json({ success: true, message: "Private note deleted." });
  } catch (err) {
    console.error("Delete admin note error:", err);
    return NextResponse.json({ error: "Failed to delete private note." }, { status: 500 });
  }
}
