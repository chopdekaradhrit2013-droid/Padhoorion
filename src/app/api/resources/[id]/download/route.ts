import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import path from "path";
import fs from "fs/promises";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;

    const existing = await prisma.resource.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        fileUrl: true,
        fileName: true,
        fileType: true,
        fileSize: true,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Resource not found." }, { status: 404 });
    }

    const fileName = existing.fileName || "study_resource.pdf";
    const mimeType = existing.fileType || "application/octet-stream";

    // 1. Data URL Handling (embedded Base64)
    if (existing.fileUrl.startsWith("data:")) {
      const commaIdx = existing.fileUrl.indexOf(",");
      if (commaIdx === -1) {
        return NextResponse.json({ error: "Corrupted file data." }, { status: 400 });
      }
      const header = existing.fileUrl.slice(0, commaIdx);
      const base64Data = existing.fileUrl.slice(commaIdx + 1);
      const mimeMatch = header.match(/:(.*?);/);
      const actualMime = mimeMatch ? mimeMatch[1] : mimeType;
      const buffer = Buffer.from(base64Data, "base64");

      await prisma.resource.update({
        where: { id },
        data: { downloadsCount: { increment: 1 } },
      });

      const headers = new Headers();
      headers.set("Content-Type", actualMime);
      headers.set(
        "Content-Disposition",
        `attachment; filename="${encodeURIComponent(fileName)}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
      );
      headers.set("Content-Length", buffer.length.toString());
      headers.set("Cache-Control", "no-store, max-age=0");

      return new NextResponse(new Uint8Array(buffer), { status: 200, headers });
    }

    // 2. Remote URL Handling (stream with attachment header so original filename downloads cleanly)
    if (existing.fileUrl.startsWith("http://") || existing.fileUrl.startsWith("https://")) {
      await prisma.resource.update({
        where: { id },
        data: { downloadsCount: { increment: 1 } },
      });
      try {
        const upstream = await fetch(existing.fileUrl);
        if (upstream.ok) {
          const remoteBuffer = Buffer.from(await upstream.arrayBuffer());
          const headers = new Headers();
          headers.set("Content-Type", upstream.headers.get("content-type") || mimeType);
          headers.set(
            "Content-Disposition",
            `attachment; filename="${encodeURIComponent(fileName)}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
          );
          headers.set("Content-Length", remoteBuffer.length.toString());
          headers.set("Cache-Control", "no-store, max-age=0");
          return new NextResponse(new Uint8Array(remoteBuffer), { status: 200, headers });
        }
      } catch {
        // Fallback to direct redirect if upstream proxy fails
      }
      return NextResponse.redirect(existing.fileUrl, 302);
    }

    // 3. Local Filesystem Handling (in public/uploads)
    const sanitizedFilename = path.basename(existing.fileUrl);
    const filePath = path.join(process.cwd(), "public", "uploads", sanitizedFilename);

    let fileBuffer: Buffer;
    try {
      fileBuffer = await fs.readFile(filePath);
    } catch {
      return NextResponse.json(
        { error: "This uploaded file is no longer present on server storage." },
        { status: 404 }
      );
    }

    await prisma.resource.update({
      where: { id },
      data: { downloadsCount: { increment: 1 } },
    });

    const headers = new Headers();
    headers.set("Content-Type", mimeType);
    headers.set(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(fileName)}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
    );
    headers.set("Content-Length", fileBuffer.length.toString());
    headers.set("Cache-Control", "no-store, max-age=0");

    return new NextResponse(new Uint8Array(fileBuffer), { status: 200, headers });
  } catch (error) {
    console.error("Resource GET download error:", error);
    return NextResponse.json({ error: "Failed to download resource" }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;

    const existing = await prisma.resource.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Resource not found." }, { status: 404 });
    }

    const resource = await prisma.resource.update({
      where: { id },
      data: {
        downloadsCount: { increment: 1 },
      },
      select: {
        id: true,
        title: true,
        fileUrl: true,
        fileName: true,
        fileType: true,
        downloadsCount: true,
      },
    });

    return NextResponse.json({
      success: true,
      downloadUrl: `/api/resources/${resource.id}/download`,
      fileUrl: `/api/resources/${resource.id}/file`,
      fileName: resource.fileName,
      downloadsCount: resource.downloadsCount,
    });
  } catch (error) {
    console.error("Download increment error:", error);
    return NextResponse.json({ error: "Failed to process download" }, { status: 500 });
  }
}
