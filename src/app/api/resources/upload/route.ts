import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUserFromRequest, unauthorizedResponse } from "@/lib/server-auth";
import { GRADES, CATEGORIES, isSubjectValidForGrade, SUBJECTS } from "@/lib/constants";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  BLOCKED_EXECUTABLE_EXTENSIONS,
  MAX_UPLOAD_BYTES,
  MIME_BY_EXTENSION,
  getFileExtension,
} from "@/lib/file-types";
import { scanStudyContent } from "@/lib/study-scanner";
import { PDFDocument } from "pdf-lib";
import path from "path";
import fs from "fs/promises";

export const dynamic = "force-dynamic";

function resolveMimeForUpload(fileName: string, rawType: string): string {
  const ext = getFileExtension(fileName);
  const cleanType = (rawType || "").toLowerCase().trim();

  if (cleanType === "application/pdf" || cleanType === "application/x-pdf") {
    return "application/pdf";
  }
  if (cleanType === "image/x-png") return "image/png";
  if (cleanType === "image/pjpeg" || cleanType === "image/jpg") return "image/jpeg";

  if (MIME_BY_EXTENSION[ext]) {
    return MIME_BY_EXTENSION[ext];
  }

  if (cleanType && cleanType !== "application/octet-stream") {
    return cleanType;
  }

  return "application/octet-stream";
}

async function mergePngJpgOnServer(files: File[], titleHint: string): Promise<{
  buffer: Buffer;
  fileName: string;
  fileType: string;
  fileSize: number;
}> {
  const pdfDoc = await PDFDocument.create();

  for (const imgFile of files) {
    const ext = getFileExtension(imgFile.name);
    const mime = resolveMimeForUpload(imgFile.name, imgFile.type);
    const bytes = new Uint8Array(await imgFile.arrayBuffer());

    let embedded;
    if (mime === "image/png" || ext === ".png") {
      embedded = await pdfDoc.embedPng(bytes);
    } else if (mime === "image/jpeg" || ext === ".jpg" || ext === ".jpeg") {
      embedded = await pdfDoc.embedJpg(bytes);
    } else {
      throw new Error(
        `Server-side multi-image PDF merge supports PNG and JPEG directly (received ${imgFile.name}). Use the web uploader to auto-convert other image formats.`
      );
    }

    const pageWidth = 595.28;
    const pageHeight = Math.max(200, (embedded.height / embedded.width) * pageWidth);
    const page = pdfDoc.addPage([pageWidth, pageHeight]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: pageWidth,
      height: pageHeight,
    });
  }

  const saved = await pdfDoc.save();
  const buffer = Buffer.from(saved);
  const baseName = (titleHint || "combined_notes")
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);

  return {
    buffer,
    fileName: `${baseName || "combined_notes"}.pdf`,
    fileType: "application/pdf",
    fileSize: buffer.length,
  };
}

export async function POST(request: Request) {
  try {
    const user = await getAuthUserFromRequest();
    if (!user) {
      return unauthorizedResponse();
    }

    const rateCheck = checkRateLimit(`upload:${user.id}`, 15, 10 * 60 * 1000);
    if (!rateCheck.success) {
      return NextResponse.json(
        {
          error: `Upload rate limit reached. Please wait ${rateCheck.retryAfterSeconds} seconds before uploading another file.`,
        },
        { status: 429 }
      );
    }

    const contentType = request.headers.get("content-type") || "";

    let title = "";
    let description = "";
    let grade = "";
    let category = "";
    let subject = "";
    let chapter = "";
    let topic = "";
    let tags = "";

    let files: File[] = [];
    let directBlobUrl = "";
    let directFileName = "";
    let directFileType = "";
    let directFileSize = 0;

    if (contentType.includes("application/json")) {
      const jsonBody = await request.json().catch(() => null);
      if (!jsonBody || typeof jsonBody !== "object") {
        return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
      }
      title = String(jsonBody.title || "").trim();
      description = String(jsonBody.description || "").trim();
      grade = String(jsonBody.grade || "").trim();
      category = String(jsonBody.category || "").trim();
      subject = String(jsonBody.subject || "").trim();
      chapter = String(jsonBody.chapter || "").trim();
      topic = String(jsonBody.topic || "").trim();
      tags = String(jsonBody.tags || "").trim();

      directBlobUrl = String(jsonBody.blobUrl || "").trim();
      directFileName = String(jsonBody.fileName || "study_resource").trim();
      directFileType = String(jsonBody.fileType || "").trim();
      directFileSize = Number(jsonBody.fileSize || 0);
    } else {
      const formData = await request.formData();

      title = ((formData.get("title") as string) || "").trim();
      description = ((formData.get("description") as string) || "").trim();
      grade = ((formData.get("grade") as string) || "").trim();
      category = ((formData.get("category") as string) || "").trim();
      subject = ((formData.get("subject") as string) || "").trim();
      chapter = ((formData.get("chapter") as string) || "").trim();
      topic = ((formData.get("topic") as string) || "").trim();
      tags = ((formData.get("tags") as string) || "").trim();

      const rawMultiFiles = formData
        .getAll("files")
        .filter((f): f is File => typeof f !== "string" && f.size > 0);
      const singleFile = formData.get("file");
      files =
        rawMultiFiles.length > 0
          ? rawMultiFiles
          : singleFile && typeof singleFile !== "string" && singleFile.size > 0
          ? [singleFile]
          : [];
    }

    if (!title || !description || !grade || !category || !subject || !chapter || !topic) {
      return NextResponse.json(
        {
          error:
            "Please fill in all required fields (title, description, grade, category, subject, chapter, topic).",
        },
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

    let fileUrl = "";
    let finalFileName = "";
    let finalMimeType = "";
    let finalFileSize = 0;
    let scanBuffer: Buffer | undefined;

    if (directBlobUrl) {
      if (!/^https:\/\//i.test(directBlobUrl)) {
        return NextResponse.json({ error: "Invalid cloud file URL." }, { status: 400 });
      }
      const ext = getFileExtension(directFileName);
      if (BLOCKED_EXECUTABLE_EXTENSIONS.has(ext)) {
        return NextResponse.json(
          { error: `Executable files (${ext}) are blocked for student safety.` },
          { status: 400 }
        );
      }
      if (!directFileSize || directFileSize > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "Uploaded file size is invalid or exceeds the 25MB limit." },
          { status: 400 }
        );
      }
      fileUrl = directBlobUrl;
      finalFileName = directFileName;
      finalMimeType = resolveMimeForUpload(directFileName, directFileType);
      finalFileSize = directFileSize;
    } else {
      if (files.length === 0) {
        return NextResponse.json(
          { error: "Please attach a non-empty file or image." },
          { status: 400 }
        );
      }

      let totalSize = 0;
      for (const f of files) {
        const ext = getFileExtension(f.name);
        if (BLOCKED_EXECUTABLE_EXTENSIONS.has(ext)) {
          return NextResponse.json(
            { error: `Executable files (${ext}) are blocked for student safety.` },
            { status: 400 }
          );
        }
        totalSize += f.size;
      }

      if (totalSize > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "File exceeds the 25MB maximum upload limit." },
          { status: 400 }
        );
      }

      let buffer: Buffer;

      if (files.length > 1) {
        // Server-side safety net if multiple PNG/JPEG images are sent directly via API
        try {
          const merged = await mergePngJpgOnServer(files, title);
          buffer = merged.buffer;
          finalFileName = merged.fileName;
          finalMimeType = merged.fileType;
          finalFileSize = merged.fileSize;
        } catch (mergeErr: any) {
          return NextResponse.json(
            { error: mergeErr.message || "Failed to merge images into PDF." },
            { status: 400 }
          );
        }
      } else {
        const target = files[0];
        buffer = Buffer.from(await target.arrayBuffer());
        finalFileName = target.name || "study_resource";
        finalMimeType = resolveMimeForUpload(finalFileName, target.type);
        finalFileSize = target.size;
      }

      scanBuffer = buffer;

      const safeDiskName =
        finalFileName.replace(/[^a-zA-Z0-9._-]/g, "_") || "study_resource";

      if (process.env.VERCEL) {
        fileUrl = `data:${finalMimeType};base64,${buffer.toString("base64")}`;
      } else {
        try {
          const uploadsDir = path.join(process.cwd(), "public", "uploads");
          await fs.mkdir(uploadsDir, { recursive: true });
          const uniqueFilename = `${Date.now()}-${safeDiskName}`;
          const destinationPath = path.join(uploadsDir, uniqueFilename);
          await fs.writeFile(destinationPath, buffer);
          fileUrl = `/uploads/${uniqueFilename}`;
        } catch (writeErr) {
          console.warn("Filesystem not writable, falling back to data URL:", writeErr);
          fileUrl = `data:${finalMimeType};base64,${buffer.toString("base64")}`;
        }
      }
    }

    const aiScan = await scanStudyContent({
      title,
      description,
      subject,
      grade,
      category,
      chapter,
      topic,
      tags,
      fileName: finalFileName,
      fileType: finalMimeType,
      buffer: scanBuffer,
    });

    const isApproved = aiScan.isStudyRelated;
    const moderationStatus = isApproved ? "APPROVED" : "PENDING_ADMIN_REVIEW";
    const aiFlagReason = isApproved ? null : aiScan.reason;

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
        fileName: finalFileName,
        fileType: finalMimeType,
        fileSize: finalFileSize,
        moderationStatus,
        aiFlagReason,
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

    if (isApproved) {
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
          pendingReview: false,
          aiScan,
          resource: {
            ...resource,
            fileUrl: `/api/resources/${resource.id}/file`,
          },
        },
        { status: 201 }
      );
    }

    // Notify all Admins that AI flagged a non-study submission for manual checking
    const admins = await prisma.user.findMany({
      where: { role: "ADMIN" },
      select: { id: true },
    });

    if (admins.length > 0) {
      await prisma.notification.createMany({
        data: admins.map((adm) => ({
          userId: adm.id,
          actorId: user.id,
          type: "MODERATION",
          title: "AI Flagged Upload for Checking",
          message: `${user.username} tried to upload "${title}" (${subject}). AI Flag: ${aiScan.reason}`,
          link: "/admin",
          isRead: false,
        })),
      });
    }

    return NextResponse.json(
      {
        message:
          "Notice: AI detected that this upload does not appear related to school or studies. It has been sent to the Admin Review Queue for checking before going live.",
        pendingReview: true,
        aiScan,
        resource: {
          ...resource,
          fileUrl: `/api/resources/${resource.id}/file`,
        },
      },
      { status: 202 }
    );
  } catch (error: any) {
    console.error("Upload resource error:", error);
    return NextResponse.json(
      { error: "Failed to upload resource. Please try again." },
      { status: 500 }
    );
  }
}
