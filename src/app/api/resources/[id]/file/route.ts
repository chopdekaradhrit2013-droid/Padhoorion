import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUserFromRequest, forbiddenResponse } from "@/lib/server-auth";
import fs from "fs/promises";
import path from "path";

export const dynamic = "force-dynamic";

function getDataUrlPayload(dataUrl: string) {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return null;

  const header = dataUrl.slice(0, commaIdx);
  const base64Body = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/^data:([^;]+);base64$/i);

  return {
    contentType: mimeMatch?.[1] || "application/octet-stream",
    buffer: Buffer.from(base64Body, "base64"),
  };
}

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const resource = await prisma.resource.findUnique({
      where: { id },
      select: {
        id: true,
        fileUrl: true,
        fileName: true,
        fileType: true,
        moderationStatus: true,
        authorId: true,
      },
    });

    if (!resource) {
      return NextResponse.json({ error: "Resource not found" }, { status: 404 });
    }

    if (resource.moderationStatus !== "APPROVED") {
      const currentUser = await getAuthUserFromRequest();
      if (!currentUser || (currentUser.id !== resource.authorId && currentUser.role !== "ADMIN")) {
        return forbiddenResponse("This upload is pending admin review.");
      }
    }

    const url = new URL(request.url);
    const isDownload = url.searchParams.get("download") === "1";

    let fileBuffer: Buffer;
    let contentType = resource.fileType || "application/octet-stream";

    if (resource.fileUrl.startsWith("data:")) {
      const payload = getDataUrlPayload(resource.fileUrl);
      if (!payload) {
        return NextResponse.json({ error: "Invalid stored file data" }, { status: 400 });
      }
      fileBuffer = payload.buffer;
      contentType = payload.contentType;
    } else if (resource.fileUrl.startsWith("/uploads/")) {
      const safeName = path.basename(resource.fileUrl);
      const filePath = path.join(process.cwd(), "public", "uploads", safeName);
      try {
        fileBuffer = await fs.readFile(filePath);
      } catch {
        return NextResponse.json(
          { error: "Uploaded file was not found on server storage." },
          { status: 404 }
        );
      }
    } else if (/^https?:\/\//i.test(resource.fileUrl)) {
      const response = await fetch(resource.fileUrl);
      if (!response.ok) {
        return NextResponse.json({ error: "External file unavailable" }, { status: 502 });
      }
      fileBuffer = Buffer.from(await response.arrayBuffer());
    } else {
      return NextResponse.json({ error: "File path is not available" }, { status: 404 });
    }

    const safeFileName = (resource.fileName || "download").replace(/[^a-zA-Z0-9._-]/g, "_");
    const headers = new Headers({
      "Content-Type": contentType,
      "Cache-Control": "no-store, max-age=0",
      "Content-Length": String(fileBuffer.length),
    });

    if (isDownload) {
      headers.set(
        "Content-Disposition",
        `attachment; filename="${safeFileName}"; filename*=UTF-8''${encodeURIComponent(safeFileName)}`
      );
    }

    return new Response(new Uint8Array(fileBuffer), { status: 200, headers });
  } catch (error) {
    console.error("Serve resource file error:", error);
    return NextResponse.json({ error: "Failed to serve file" }, { status: 500 });
  }
}
