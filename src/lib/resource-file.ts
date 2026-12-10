import fs from "fs/promises";
import path from "path";

export function parseDataUrlPayload(dataUrl: string): {
  contentType: string;
  buffer: Buffer;
} | null {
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

export async function loadResourceFileBuffer(
  fileUrl: string,
  fallbackMime = "application/octet-stream"
): Promise<{ buffer: Buffer; contentType: string }> {
  if (fileUrl.startsWith("data:")) {
    const payload = parseDataUrlPayload(fileUrl);
    if (!payload) {
      throw new Error("INVALID_DATA_URL");
    }
    return payload;
  }

  if (fileUrl.startsWith("/uploads/")) {
    const safeName = path.basename(fileUrl);
    const filePath = path.join(process.cwd(), "public", "uploads", safeName);
    const buffer = await fs.readFile(filePath);
    return { buffer, contentType: fallbackMime };
  }

  if (/^https?:\/\//i.test(fileUrl)) {
    const response = await fetch(fileUrl);
    if (!response.ok) {
      throw new Error("EXTERNAL_UNAVAILABLE");
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    return { buffer, contentType: fallbackMime };
  }

  throw new Error("MISSING_PATH");
}

/**
 * Strips potentially unsafe scriptable constructs from mammoth HTML output
 * before rendering inside the in-browser document reader.
 */
export function sanitizeDocxHtml(rawHtml: string): string {
  return rawHtml
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, "")
    .replace(/<(object|embed|link|meta)[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*["']\s*javascript:[^"']*["']/gi, '$1="#"');
}

