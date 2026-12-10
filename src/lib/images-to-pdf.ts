import { PDFDocument } from "pdf-lib";

const MAX_IMAGE_DIMENSION = 1800;
const JPEG_QUALITY = 0.86;

/**
 * Renders any browser-supported image File into normalized JPEG bytes via Canvas,
 * automatically fixing orientation and compressing oversized phone photos.
 */
async function fileToNormalizedJpeg(file: File): Promise<{
  bytes: Uint8Array;
  width: number;
  height: number;
}> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode image: ${file.name}`));
      el.src = objectUrl;
    });

    let targetWidth = img.naturalWidth || img.width || 1200;
    let targetHeight = img.naturalHeight || img.height || 1600;

    if (targetWidth > MAX_IMAGE_DIMENSION || targetHeight > MAX_IMAGE_DIMENSION) {
      const ratio = Math.min(
        MAX_IMAGE_DIMENSION / targetWidth,
        MAX_IMAGE_DIMENSION / targetHeight
      );
      targetWidth = Math.round(targetWidth * ratio);
      targetHeight = Math.round(targetHeight * ratio);
    }

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Browser canvas context is unavailable.");
    }

    // White background ensures transparent PNGs/SVGs render cleanly in PDF
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const jpegBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error(`Failed to encode ${file.name} as JPEG.`));
        },
        "image/jpeg",
        JPEG_QUALITY
      );
    });

    const arrayBuffer = await jpegBlob.arrayBuffer();
    return {
      bytes: new Uint8Array(arrayBuffer),
      width: targetWidth,
      height: targetHeight,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Converts multiple image files into a single multi-page PDF File.
 * Preserves each image's aspect ratio cleanly on an A4-scaled page.
 */
export async function convertImagesToPdf(
  imageFiles: File[],
  titleHint?: string
): Promise<File> {
  if (!imageFiles.length) {
    throw new Error("No images provided for PDF conversion.");
  }

  const pdfDoc = await PDFDocument.create();

  for (const file of imageFiles) {
    const { bytes, width, height } = await fileToNormalizedJpeg(file);
    const embeddedImage = await pdfDoc.embedJpg(bytes);

    // Scale page width to standard A4 width (595.28 pt) while keeping exact image aspect ratio
    const pageWidth = 595.28;
    const pageHeight = Math.max(200, (height / width) * pageWidth);

    const page = pdfDoc.addPage([pageWidth, pageHeight]);
    page.drawImage(embeddedImage, {
      x: 0,
      y: 0,
      width: pageWidth,
      height: pageHeight,
    });
  }

  const pdfBytes = await pdfDoc.save();
  const baseName = (titleHint || "combined_notes")
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
  const finalName = `${baseName || "combined_notes"}.pdf`;

  return new File([new Uint8Array(pdfBytes)], finalName, {
    type: "application/pdf",
  });
}

