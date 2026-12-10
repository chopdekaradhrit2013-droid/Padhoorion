import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { loadResourceFileBuffer, sanitizeDocxHtml } from "@/lib/resource-file";
import mammoth from "mammoth";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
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
      },
    });

    if (!resource) {
      return NextResponse.json({ error: "Resource not found" }, { status: 404 });
    }

    const lowerName = (resource.fileName || "").toLowerCase();
    const isDocx =
      lowerName.endsWith(".docx") ||
      (resource.fileType || "").includes(
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );

    if (!isDocx) {
      return NextResponse.json(
        { error: "Inline Word preview is supported for .docx files." },
        { status: 400 }
      );
    }

    let fileBuffer: Buffer;
    try {
      const loaded = await loadResourceFileBuffer(resource.fileUrl, resource.fileType);
      fileBuffer = loaded.buffer;
    } catch {
      return NextResponse.json(
        { error: "Document file unavailable on server storage." },
        { status: 404 }
      );
    }

    const result = await mammoth.convertToHtml({ buffer: fileBuffer });
    const safeHtml = sanitizeDocxHtml(result.value || "<p><em>Empty document.</em></p>");

    return NextResponse.json({
      html: safeHtml,
      warningsCount: result.messages.length,
    });
  } catch (error) {
    console.error("DOCX preview error:", error);
    return NextResponse.json(
      { error: "Unable to render Word document preview. Please download to view." },
      { status: 500 }
    );
  }
}

