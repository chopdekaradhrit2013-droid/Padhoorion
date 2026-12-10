import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { getAuthUserFromRequest } from "@/lib/server-auth";
import { MAX_UPLOAD_BYTES } from "@/lib/file-types";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    blobEnabled: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
  });
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json(
      { error: "Direct cloud blob storage is not configured on this server." },
      { status: 501 }
    );
  }

  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async () => {
        const user = await getAuthUserFromRequest();
        if (!user) {
          throw new Error("Please log in before uploading files.");
        }

        return {
          maximumSizeInBytes: MAX_UPLOAD_BYTES,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ userId: user.id }),
        };
      },
      onUploadCompleted: async () => {
        // Metadata is persisted immediately after client upload by POST /api/resources/upload
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (error: any) {
    const message = error?.message || "Failed to authorize blob upload";
    const status = message.toLowerCase().includes("log in") ? 401 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

