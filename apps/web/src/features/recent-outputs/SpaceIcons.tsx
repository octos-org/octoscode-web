import { svgProps } from "../../ui/svg-props.ts";
import {
  BookOpenIcon,
  FileIcon,
  FolderIcon,
  GlobeIcon,
} from "../../ui/Icon.tsx";
import type { SpaceKind } from "./space-model.ts";
import styles from "./RecentOutputsPage.module.css";

const drawings = {
  grid: <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />,
  list: <path d="M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13" />,
  filter: <path d="M3 6h18M6 12h12M9 18h6" />,
  slides: (
    <>
      <rect x="2" y="4" width="20" height="14" rx="2" />
      <path d="M12 18v3M8 21h8M6 14v-3m4 3V8m4 6v-4" />
    </>
  ),
  sheet: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 9h18M3 15h18M9 9v12M15 9v12" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="9" cy="9" r="2" />
      <path d="m3 17 5-4 3 3 5-6 5 5" />
    </>
  ),
  media: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="m10 8 6 4-6 4z" />
    </>
  ),
  code: <path d="m7 6-5 6 5 6m10-12 5 6-5 6m-3-15-4 18" />,
};

export function SpaceGlyph({
  name,
  size = 19,
}: {
  name: keyof typeof drawings | SpaceKind | "folder";
  size?: number;
}) {
  if (name === "research") return <BookOpenIcon size={size} />;
  if (name === "document" || name === "other") return <FileIcon size={size} />;
  if (name === "site") return <GlobeIcon size={size} />;
  if (name === "folder") return <FolderIcon size={size} />;
  return (
    <svg {...svgProps(size, "0 0 24 24", undefined)}>{drawings[name]}</svg>
  );
}

export function TemplateArt({
  kind,
}: {
  kind: "research" | "slides" | "site" | "gallery";
}) {
  return (
    <span aria-hidden="true" className={styles.cover} data-art={kind}>
      {kind === "research" && (
        <span className={styles.paper}>
          <span className={styles.paperHeadline} />
          <span className={styles.paperLines} />
          <svg viewBox="0 0 154 48">
            <path
              className={styles.area}
              d="M0 43 18 35 32 39 55 23 76 31 91 18 108 24 126 14 141 19 154 4V48H0Z"
            />
            <path
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              d="M0 43 18 35 32 39 55 23 76 31 91 18 108 24 126 14 141 19 154 4"
            />
          </svg>
          <span className={styles.paperLines} />
        </span>
      )}
      {kind === "slides" && (
        <span className={styles.deck}>
          <span className={styles.slideTitle} />
          <span className={styles.slideLines} />
          <span className={styles.arcs} />
        </span>
      )}
      {kind === "site" && (
        <span className={styles.miniSite}>
          <span className={styles.browserDots}>•••</span>
          <svg viewBox="0 0 200 84" preserveAspectRatio="none">
            <circle cx="134" cy="39" r="23" className={styles.sun} />
            <path
              className={styles.hill}
              d="M0 58 Q32 22 70 46 T136 54 T200 29V84H0Z"
            />
            <path
              d="M0 57 Q34 47 70 63 T140 62 T200 48V84H0Z"
              fill="currentColor"
            />
          </svg>
          <span className={styles.siteFooter} />
        </span>
      )}
      {kind === "gallery" && (
        <span className={styles.mosaic}>
          <span>
            <SpaceGlyph name="slides" size={32} />
          </span>
          <span>
            <SpaceGlyph name="sheet" size={29} />
          </span>
          <span>
            <SpaceGlyph name="image" size={38} />
          </span>
        </span>
      )}
    </span>
  );
}
