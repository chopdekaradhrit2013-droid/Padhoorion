import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUserFromRequest, unauthorizedResponse } from "@/lib/server-auth";
import { GRADES, CATEGORIES } from "@/lib/constants";
import { checkRateLimit } from "@/lib/rate-limit";
import path from "path";
import fs from "fs/promises";

export const dynamic = "force-dynamic";

// Max file size: 25 MB
const MAX_FILE_SIZE = 25 * 1024 * 1024;

const MIME_MAP_BY_EXT: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/x-pdf",
  "image/png",
  "image/x-png",
  "image/jpeg",
  "image/jpg",
  "image/pjpeg",
  "image/webp",
  "image/svg+xml",
]);

function resolveCanonicalMime(file: File): string | null {
  const ext = path.extname(file.name || "").toLowerCase();
  const rawType = (file.type || "").toLowerCase().trim();

  if (rawType === "application/pdf" || rawType === "application/x-pdf") {
    return "application/pdf";
  }
  if (rawType === "image/png" || rawType === "image/x-png") {
    return "image/png";
  }
  if (rawType === "image/jpeg" || rawType === "image/jpg" || rawType === "image/pjpeg") {
    return "image/jpeg";
  }
  if (rawType === "image/webp") {
    return "image/webp";
  }
  if (rawType === "image/svg+xml") {
    return "image/svg+xml";
  }

  // Fallback to extension if browser reports empty or application/octet-stream
  if ((!rawType || rawType === "application/octet-stream" || ALLOWED_MIME_TYPES.has(rawType)) && MIME_MAP_BY_EXT[ext]) {
    return MIME_MAP_BY_EXT[ext];
  }

  return null;
}

export async function POST(request: Request) {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) {
      return unauthorizedResponse();
    }

    // Rate Limiting: 15 uploads per 10 minutes
    const rateCheck = checkRateLimit(`upload:${user.id}`, 15, 10 * 60 * 1000);
    if (!rateCheck.success) {
      return NextResponse.json(
        { error: `Upload rate limit reached. Please wait ${rateCheck.retryAfterSeconds} seconds before uploading another file.` },
        { status: 429 }
      );
    }

    const formData = await request.formData();

    const title = ((formData.get("title") as string) || "").trim();
    const description = ((formData.get("description") as string) || "").trim();
    const grade = ((formData.get("grade") as string) || "").trim();
    const category = ((formData.get("category") as string) || "").trim();
    const subject = ((formData.get("subject") as string) || "").trim();
    const chapter = ((formData.get("chapter") as string) || "").trim();
    const topic = ((formData.get("topic") as string) || "").trim();
    const tags = ((formData.get("tags") as string) || "").trim();
    const file = formData.get("file") as File | null;

    if (!title || !description || !grade || !category || !subject || !chapter || !topic) {
      return NextResponse.json(
        { error: "Please fill in all required fields (title, description, grade, category, subject, chapter, topic)." },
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

    if (!file || typeof file === "string" || file.size === 0) {
      return NextResponse.json(
        { error: "Please attach a non-empty PDF document or image file." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "File exceeds the 25MB maximum upload limit." },
        { status: 400 }
      );
    }

    const canonicalMime = resolveCanonicalMime(file);
    if (!canonicalMime) {
      return NextResponse.json(
        { error: "Only PDF documents and image files (PNG, JPG, WEBP, SVG) are supported." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let fileUrl = "";
    const safeOriginalName = (file.name || "study_note").replace(/[^a-zA-Z0-9._-]/g, "_") || "study_note.pdf";

    // On Vercel serverless containers, public/uploads is ephemeral/read-only, so store inline Data URL in DB.
    // On local / persistent servers, save to public/uploads/.
    if (process.env.VERCEL) {
      fileUrl = `data:${canonicalMime};base64,${buffer.toString("base64")}`;
    } else {
      try {
        const uploadsDir = path.join(process.cwd(), "public", "uploads");
        await fs.mkdir(uploadsDir, { recursive: true });
        const uniqueFilename = `${Date.now()}-${safeOriginalName}`;
        const destinationPath = path.join(uploadsDir, uniqueFilename);
        await fs.writeFile(destinationPath, buffer);
        fileUrl = `/uploads/${uniqueFilename}`;
      } catch (writeErr) {
        console.warn("Filesystem not writable, falling back to data URL:", writeErr);
        fileUrl = `data:${canonicalMime};base64,${buffer.toString("base64")}`;
      }
    }

    const resource = await prisma.resource.create({
      data: {
        title,
        description,
        grade,
        category,
        subject,
        chapter,
        topic,
        tags,
        fileUrl,
        fileName: file.name || safeOriginalName,
        fileType: canonicalMime,
        fileSize: file.size,
        authorId: user.id,
        authorGradeAtPublish: user.grade,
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

    await prisma.activity.create({
      data: {
        userId: user.id,
        type: "UPLOAD",
        title: `Uploaded ${category}`,
        description: `${title} (${grade} • ${subject})`,
        gradeAtTime: user.grade,
        targetId: resource.id,
      },
    });

    return NextResponse.json(
      {
        message: "Resource uploaded successfully!",
        resource: {
          ...resource,
          fileUrl: `/api/resources/${resource.id}/file`,
        },
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("Upload resource error:", error);
    return NextResponse.json(
      { error: "Failed to upload resource. Please try again." },
      { status: 500 }
    );
  }
}
