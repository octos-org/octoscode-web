import { Unzip, UnzipInflate } from "fflate";

// Inflate only the parts needed for the preview. Count bytes as they arrive
// because a streaming archive can defer the uncompressed size.
export function readOfficeParts(
  bytes: Uint8Array,
  wanted: (path: string) => boolean,
) {
  const parts = new Map<string, Uint8Array<ArrayBuffer>>();
  let remaining = 12 * 1024 * 1024;
  let entries = 0;
  const zip = new Unzip((entry) => {
    if (++entries > 10_000) throw new Error("Too many archive entries");
    if (!wanted(entry.name)) return;
    const chunks: Uint8Array[] = [];
    let length = 0;
    entry.ondata = (error, chunk, done) => {
      if (error) throw error;
      remaining -= chunk.byteLength;
      if (remaining < 0) throw new Error("Office preview limit exceeded");
      chunks.push(chunk);
      length += chunk.byteLength;
      if (!done) return;
      const part = new Uint8Array(length);
      let offset = 0;
      for (const data of chunks) {
        part.set(data, offset);
        offset += data.byteLength;
      }
      parts.set(entry.name, part);
    };
    entry.start();
  });
  zip.register(UnzipInflate);
  const chunk = 4096;
  for (let i = 0; i < bytes.length; i += chunk) {
    zip.push(bytes.subarray(i, i + chunk), i + chunk >= bytes.length);
  }
  return parts;
}
