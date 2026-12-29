import { Unzip, UnzipInflate } from "fflate";
import { useEffect, useState } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./ArtifactPreview.module.css";

const presentation = "ppt/presentation.xml";
const relationships = "ppt/_rels/presentation.xml.rels";

// Only inflate the slide text and the two parts that define its reading order.
// Count the bytes actually produced, including archives with deferred sizes.
function slideParts(bytes: Uint8Array) {
  const parts = new Map<string, string>();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let remaining = 12 * 1024 * 1024;
  let entries = 0;
  const zip = new Unzip((entry) => {
    const path = entry.name;
    if (++entries > 10_000) throw new Error("Too many archive entries");
    if (
      path !== presentation &&
      path !== relationships &&
      !/^ppt\/slides\/slide\d+\.xml$/.test(path)
    )
      return;
    let xml = "";
    entry.ondata = (error, data, done) => {
      if (error) throw error;
      remaining -= data.byteLength;
      if (remaining < 0) throw new Error("Slide preview limit exceeded");
      xml += decoder.decode(data, { stream: !done });
      if (done) parts.set(path, xml);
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

function readOutline(bytes: Uint8Array): string[][] {
  const parts = slideParts(bytes);
  const parser = new DOMParser();
  function elements(path: string, localName: string) {
    const xml = parts.get(path);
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
  if (!outline)
    return (
      <div role="status" className={styles.message}>
        {outline === null
          ? t(
              "Could not read the slide outline. Download the presentation to view it.",
            )
          : t("Loading preview…")}
      </div>
    );
  return (
    <div className={styles.outline}>
      <p>{t("Slide outline · {count} slides", { count: outline.length })}</p>
      <ol>
        {outline.map(([heading, ...rest], index) => (
          <li key={index}>
            <span>{t("Slide {number}", { number: index + 1 })}</span>
            <h3>{heading || t("No text on this slide")}</h3>
            {rest.length > 0 && <p>{rest.join("\n")}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}
