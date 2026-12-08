/**
 * PadhoOrion Universal File Download Utility
 * Handles downloads using Blob Object URLs so browsers reliably trigger
 * the native download manager without opening preview tabs or blocking popups.
 */

export async function downloadResource(
  resourceId: string,
  fileName: string,
  fallbackFileUrl?: string
): Promise<boolean> {
  const downloadApiUrl = `/api/resources/${resourceId}/download`;

  try {
    const response = await fetch(downloadApiUrl);

    if (!response.ok) {
      let errorMsg = `Download failed (HTTP ${response.status}).`;
      try {
        const errJson = await response.json();
        if (errJson?.error) errorMsg = errJson.error;
      } catch {}

      if (fallbackFileUrl && !fallbackFileUrl.startsWith("data:")) {
        const ok = await downloadFromUrl(fallbackFileUrl, fileName);
        if (ok) return true;
      }

      alert(errorMsg);
      return false;
    }

    const blob = await response.blob();
    triggerBlobDownload(blob, fileName);
    return true;
  } catch (err) {
    console.warn("Direct blob download failed:", err);
    if (fallbackFileUrl) {
      try {
        return await downloadFromUrl(fallbackFileUrl, fileName);
      } catch (fallbackErr) {
        console.warn("Fallback download failed:", fallbackErr);
      }
    }
    alert("Could not download the file right now. Please try again.");
    return false;
  }
}

export async function downloadFromUrl(url: string, fileName: string): Promise<boolean> {
  try {
    const res = await fetch(url);
    if (!res.ok) return false;
    const blob = await res.blob();
    triggerBlobDownload(blob, fileName);
    return true;
  } catch {
    return false;
  }
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const blobUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.style.display = "none";
  link.href = blobUrl;
  link.download = fileName || "study_resource.pdf";
  document.body.appendChild(link);
  link.click();

  setTimeout(() => {
    document.body.removeChild(link);
    window.URL.revokeObjectURL(blobUrl);
  }, 1000);
}
