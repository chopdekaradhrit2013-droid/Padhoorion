export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

export const BLOCKED_EXECUTABLE_EXTENSIONS = new Set([
  ".exe",
  ".bat",
  ".cmd",
  ".msi",
  ".sh",
  ".dll",
  ".vbs",
  ".scr",
  ".com",
  ".app",
  ".dmg",
]);

export const MIME_BY_EXTENSION: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".bmp": "image/bmp",
  ".svg": "image/svg+xml",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".odt": "application/vnd.oasis.opendocument.text",
  ".ods": "application/vnd.oasis.opendocument.spreadsheet",
  ".odp": "application/vnd.oasis.opendocument.presentation",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".rtf": "application/rtf",
  ".json": "application/json",
  ".zip": "application/zip",
  ".rar": "application/vnd.rar",
  ".7z": "application/x-7z-compressed",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".mp4": "video/mp4",
  ".py": "text/plain; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};

export function getFileExtension(fileName: string): string {
  const idx = (fileName || "").lastIndexOf(".");
  if (idx === -1) return "";
  return fileName.slice(idx).toLowerCase();
}

export function isImageFile(fileName: string, fileType?: string): boolean {
  const ext = getFileExtension(fileName);
  const type = (fileType || "").toLowerCase();
  if (type.startsWith("image/")) return true;
  return [".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".svg", ".avif", ".heic"].includes(ext);
}

export function isPdfFile(fileName: string, fileType?: string): boolean {
  const ext = getFileExtension(fileName);
  const type = (fileType || "").toLowerCase();
  return type.includes("pdf") || ext === ".pdf";
}

export function isTextPreviewable(fileName: string, fileType?: string): boolean {
  const ext = getFileExtension(fileName);
  const type = (fileType || "").toLowerCase();
  return (
    type.startsWith("text/") ||
    type === "application/json" ||
    [".txt", ".md", ".csv", ".json", ".py", ".css"].includes(ext)
  );
}

export function getDisplayFileBadge(fileName: string, fileType?: string): {
  kind: "pdf" | "image" | "doc";
  label: string;
} {
  if (isPdfFile(fileName, fileType)) {
    return { kind: "pdf", label: "PDF" };
  }
  if (isImageFile(fileName, fileType)) {
    return { kind: "image", label: "Image" };
  }
  const ext = getFileExtension(fileName).replace(".", "").toUpperCase();
  return {
    kind: "doc",
    label: ext && ext.length <= 6 ? ext : "File",
  };
}

