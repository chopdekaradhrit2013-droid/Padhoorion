/**
 * Client & shared helpers for image-only profile picture uploads (PNG, JPG, WEBP, GIF).
 */

export const MAX_AVATAR_RAW_BYTES = 10 * 1024 * 1024; // 10 MB input file
export const MAX_AVATAR_STORED_CHARS = 2 * 1024 * 1024; // ~1.5 MB binary after encoding

const ALLOWED_AVATAR_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

const ALLOWED_AVATAR_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp", ".gif"];

export function isAllowedAvatarFileNameAndType(fileName: string, mimeType: string): boolean {
  const cleanMime = (mimeType || "").toLowerCase().trim();
  if (ALLOWED_AVATAR_MIMES.has(cleanMime)) return true;
  const lower = (fileName || "").toLowerCase();
  return ALLOWED_AVATAR_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function isValidStoredAvatarValue(value: string): boolean {
  if (!value) return true;
  if (value.length > MAX_AVATAR_STORED_CHARS) return false;
  return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(value);
}

/**
 * Center-crops and scales an uploaded PNG/JPG/WEBP/GIF image cleanly to a 256x256 avatar
 * in the browser so profile pictures save permanently and load quickly everywhere.
 */
export async function processAvatarImageFile(file: File): Promise<string> {
  if (!isAllowedAvatarFileNameAndType(file.name, file.type)) {
    throw new Error("Please select a PNG, JPG, JPEG, WEBP, or GIF image.");
  }

  if (file.size === 0) {
    throw new Error("Selected image file is empty.");
  }

  if (file.size > MAX_AVATAR_RAW_BYTES) {
    throw new Error("Profile picture must be under 10 MB.");
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read the selected image."));
    reader.readAsDataURL(file);
  });

  // Load into an HTML Image element so we can resize cleanly to 256x256
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new window.Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Could not decode image. Please try a valid PNG or JPG file."));
    el.src = rawDataUrl;
  });

  const targetSize = 256;
  const canvas = document.createElement("canvas");
  canvas.width = targetSize;
  canvas.height = targetSize;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return rawDataUrl;
  }

  // Center-crop to square
  const srcSize = Math.min(img.width, img.height);
  const srcX = (img.width - srcSize) / 2;
  const srcY = (img.height - srcSize) / 2;

  ctx.drawImage(img, srcX, srcY, srcSize, srcSize, 0, 0, targetSize, targetSize);

  const lower = file.name.toLowerCase();
  const isPng = file.type === "image/png" || lower.endsWith(".png");

  if (isPng) {
    const pngUrl = canvas.toDataURL("image/png");
    if (pngUrl.length <= 120_000) {
      return pngUrl;
    }
  }

  // Compact JPEG keeps avatar fast & small (~15-35 KB) across mobile/Safari/serverless
  return canvas.toDataURL("image/jpeg", 0.84);
}
