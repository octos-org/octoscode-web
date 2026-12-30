import { useEffect, useState } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import { readOfficeParts } from "./office-parts.ts";
import styles from "./ArtifactPreview.module.css";

export function designCraftCover(bytes: Uint8Array): Blob {
  const parts = readOfficeParts(bytes, (path) => path === "preview.png");
  const png = parts.get("preview.png");
  if (!png || png.length < 24) throw new Error("Missing DesignCraft cover");
  const header = new DataView(png.buffer, png.byteOffset, png.byteLength);
  if (
    header.getUint32(0) !== 0x89504e47 ||
    header.getUint32(4) !== 0x0d0a1a0a ||
    header.getUint32(12) !== 0x49484452 ||
    header.getUint32(16) * header.getUint32(20) > 4096 * 4096
  ) {
    throw new Error("Invalid DesignCraft cover");
  }
  return new Blob([png], { type: "image/png" });
}

export default function DesignCraftPreview({
  blob,
  name,
}: {
  blob: Blob;
  name: string;
}) {
  const t = useUiText();
  const [url, setUrl] = useState<string | null>();
  useEffect(() => {
    let current = true;
    let preview: string | undefined;
    setUrl(undefined);
    void blob
      .arrayBuffer()
      .then((bytes) => {
        if (!current) return;
        preview = URL.createObjectURL(designCraftCover(new Uint8Array(bytes)));
        setUrl(preview);
      })
      .catch(() => {
        if (current) setUrl(null);
      });
    return () => {
      current = false;
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [blob]);

  if (!url)
    return (
      <div className={styles.message} role="status">
        {url === null
          ? t(
              "No readable preview. Download the file to open it in DesignCraft.",
            )
          : t("Loading preview…")}
      </div>
    );
  return (
    <figure className={styles.cover}>
      <img src={url} alt={name} decoding="async" onError={() => setUrl(null)} />
      <figcaption>{t("Embedded first page")}</figcaption>
    </figure>
  );
}
