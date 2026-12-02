// Android Chrome hands `<a download="blob:...">` off to the system Download
// Manager asynchronously across IPC; revoking the object URL on a 0ms timer
// aborts the download. Keep the URL alive long enough for mobile handoff, and
// clean up early if the page unloads.
const BLOB_DOWNLOAD_REVOKE_DELAY_MS = 60_000;

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.append(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    let revoked = false;
    const revoke = () => {
      if (revoked) return;
      revoked = true;
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", revoke);
      URL.revokeObjectURL(url);
    };
    const timer = window.setTimeout(revoke, BLOB_DOWNLOAD_REVOKE_DELAY_MS);
    window.addEventListener("pagehide", revoke, { once: true });
  }
}

/** Made in the browser and handed to it as a download; nothing is stored. */
export function downloadText(text: string, name: string, type: string) {
  downloadBlob(new Blob([text], { type }), name);
}
