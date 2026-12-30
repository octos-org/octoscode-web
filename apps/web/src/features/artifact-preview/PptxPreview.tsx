import { useEffect, useState } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import { PptxDeckCover } from "./PptxDeckCover.tsx";
import { PptxPlay } from "./PptxPlay.tsx";
import { readOfficeParts } from "./office-parts.ts";
import styles from "./ArtifactPreview.module.css";

const presentation = "ppt/presentation.xml";
const relationships = "ppt/_rels/presentation.xml.rels";

function readOutline(bytes: Uint8Array): string[][] {
  const parts = readOfficeParts(
    bytes,
    (path) =>
      path === presentation ||
      path === relationships ||
      /^ppt\/slides\/slide\d+\.xml$/.test(path),
  );
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const parser = new DOMParser();
  function elements(path: string, localName: string) {
    const xml = decoder.decode(parts.get(path));
    if (!xml || /<!DOCTYPE/i.test(xml)) throw new Error("Invalid slide part");
    const doc = parser.parseFromString(xml, "application/xml");
    if (doc.getElementsByTagName("parsererror").length)
      throw new Error("Invalid slide XML");
    return Array.from(doc.getElementsByTagNameNS("*", localName));
  }
  const targets = new Map<string, string>();
  for (const rel of elements(relationships, "Relationship")) {
    const id = rel.getAttribute("Id");
    const target = rel.getAttribute("Target");
    if (!id || !target || rel.getAttribute("TargetMode") === "External")
      continue;
    targets.set(id, target.startsWith("/") ? target.slice(1) : "ppt/" + target);
  }
  const order = elements(presentation, "sldId");
  if (order.length === 0 || order.length > 500)
    throw new Error("Cannot preview this slide count");
  const slides = new Map<string, string[]>();
  return order.map((el) => {
    const id = Array.from(el.attributes).find(
      (attr) => attr.localName === "id" && attr.namespaceURI,
    )?.value;
    const path = id && targets.get(id);
    if (!path) throw new Error("Missing slide relationship");
    const cached = slides.get(path);
    if (cached) return cached;
    const lines = elements(path, "p")
      .map((p) =>
        Array.from(p.getElementsByTagNameNS("*", "t"), (run) => run.textContent)
          .join("")
          .trim(),
      )
      .filter(Boolean);
    slides.set(path, lines);
    return lines;
  });
}

export default function PptxPreview({ blob }: { blob: Blob }) {
  const t = useUiText();
  const [outline, setOutline] = useState<string[][] | null>();
  useEffect(() => {
    let current = true;
    setOutline(undefined);
    void blob
      .arrayBuffer()
      .then((buffer) => {
        if (current) setOutline(readOutline(new Uint8Array(buffer)));
      })
      .catch(() => {
        if (current) setOutline(null);
      });
    return () => {
      current = false;
    };
  }, [blob]);
  return (
    <div className={styles.outline}>
      <p className={styles.slideHeading}>
        <span role="status">
          {outline
            ? t("Slide outline · {count} slides", { count: outline.length })
            : outline === null
              ? t("Slide outline unavailable")
              : t("Loading preview…")}
        </span>
        <PptxPlay blob={blob} />
      </p>
      <PptxDeckCover blob={blob} name="" />
      {outline && (
        <ol>
          {outline.map(([heading, ...rest], index) => (
            <li key={index}>
              <span>{t("Slide {number}", { number: index + 1 })}</span>
              <h3>{heading || t("No text on this slide")}</h3>
              {rest.length > 0 && <p>{rest.join("\n")}</p>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
