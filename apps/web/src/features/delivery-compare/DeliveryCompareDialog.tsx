import { useEffect, useMemo, useState } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import type { AttachmentAccess } from "../timeline/attachment-access.ts";
import { attachmentName } from "../timeline/attachments.ts";
import { diffLines, type DiffLine } from "./diff-lines.ts";
import { diffCsv, type CsvDiff } from "./diff-csv.ts";
import {
  compareModeFor,
  type DeliveryBytesCache,
  type DeliveryVersion,
} from "./delivery-versions.ts";
import styles from "./DeliveryCompareDialog.module.css";

/**
 * N84: two delivered versions of one path, compared honestly. Text and CSV
 * show real content diffs; other kinds compare size and delivery order only
 * and offer downloads. A version whose bytes were never captured (evicted
 * from the session's shelf, or a session opened after the fact) reports
 * itself unavailable instead of borrowing the server's latest copy.
 */
export function DeliveryCompareDialog({
  path,
  versions,
  access,
  bytes,
  onClose,
}: {
  path: string;
  versions: readonly DeliveryVersion[];
  access: AttachmentAccess | null;
  bytes: DeliveryBytesCache;
  onClose: () => void;
}) {
  const t = useUiText();
  const name = attachmentName(path);
  const mode = compareModeFor(path);
  const [olderKey, setOlderKey] = useState(versions[0]!.key);
  const [newerKey, setNewerKey] = useState(versions[versions.length - 1]!.key);
  const [live, setLive] = useState<string | null>(null);
  const [liveFailed, setLiveFailed] = useState(false);
  const older = versions.find((version) => version.key === olderKey)!;
  const newer = versions.find((version) => version.key === newerKey)!;
  const latest = versions[versions.length - 1]!;

  // The latest delivery still lives on the server; older versions only exist
  // on this browser's shelf. Fetch the live copy once per dialog.
  useEffect(() => {
    if (mode === "meta" || !access) return;
    if (bytes.get(latest.key) !== undefined) return;
    let cancelled = false;
    void access
      .download(latest.path)
      .then((blob) => blob.text())
      .then((text) => {
        if (!cancelled) setLive(text);
      })
      .catch(() => {
        if (!cancelled) setLiveFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [access, bytes, latest.key, latest.path, mode]);

  const contentFor = (version: DeliveryVersion): string | null | undefined => {
    const cached = bytes.get(version.key);
    if (cached !== undefined) return cached;
    if (version.key === latest.key) {
      if (live !== null) return live;
      if (liveFailed) return undefined; // known missing
      return null; // still loading
    }
    return undefined; // older version, never captured
  };
  const olderText = contentFor(older);
  const newerText = contentFor(newer);

  const result = useMemo(() => {
    if (mode === "meta" || olderText == null || newerText == null) return null;
    return mode === "csv"
      ? diffCsv(olderText, newerText)
      : diffLines(olderText, newerText);
  }, [mode, olderText, newerText]);

  const versionLabel = (version: DeliveryVersion) =>
    t("Version {index} · turn {turn}", {
      index: String(version.index),
      turn: version.turnId ? version.turnId.slice(0, 8) : "—",
    });
  const swap = () => {
    setOlderKey(newerKey);
    setNewerKey(olderKey);
  };
  const unavailable = (version: DeliveryVersion) => (
    <p className={styles.unavailable} role="status">
      {t("Version {index}: this copy's content is no longer available.", {
        index: String(version.index),
      })}
    </p>
  );

  return (
    <ModalSurface
      onEscape={onClose}
      labelledBy="delivery-compare-title"
      backdropClassName={styles.backdrop!}
      dialogClassName={styles.dialog!}
      closeOnBackdrop
    >
      <h2 id="delivery-compare-title" className={styles.title}>
        {t("Compare delivered versions of {name}", { name })}
      </h2>
      <div className={styles.pick}>
        <label className={styles.field}>
          {t("Older version")}
          <select
            aria-label={t("Older version")}
            value={olderKey}
            onChange={(event) => setOlderKey(event.target.value)}
          >
            {versions.map((version) => (
              <option key={version.key} value={version.key}>
                {versionLabel(version)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={styles.swap} onClick={swap}>
          {t("Swap versions")}
        </button>
        <label className={styles.field}>
          {t("Newer version")}
          <select
            aria-label={t("Newer version")}
            value={newerKey}
            onChange={(event) => setNewerKey(event.target.value)}
          >
            {versions.map((version) => (
              <option key={version.key} value={version.key}>
                {versionLabel(version)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {mode === "meta" ? (
        <table className={styles.meta}>
          <tbody>
            {[older, newer].map((version, index) => (
              <tr key={version.key}>
                <th scope="row">{versionLabel(version)}</th>
                <td>
                  {version.sizeBytes === undefined
                    ? t("Size unknown")
                    : t("{bytes} bytes", { bytes: String(version.sizeBytes) })}
                </td>
                <td>
                  <button
                    type="button"
                    onClick={() => {
                      void access?.download(version.path).then((blob) => {
                        const url = URL.createObjectURL(blob);
                        const link = document.createElement("a");
                        link.href = url;
                        link.download = name;
                        link.click();
                        URL.revokeObjectURL(url);
                      });
                    }}
                  >
                    {index === 0 ? t("Download older") : t("Download newer")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : olderText === undefined ? (
        unavailable(older)
      ) : newerText === undefined ? (
        unavailable(newer)
      ) : olderText === null || newerText === null ? (
        <p className={styles.unavailable} role="status">
          {t("Loading the latest copy…")}
        </p>
      ) : result === null ? (
        <p className={styles.unavailable} role="status">
          {t("Too large to compare line by line; sizes and times above.")}
        </p>
      ) : mode === "csv" ? (
        <CsvResult diff={result as CsvDiff} />
      ) : (
        <ul className={styles.diff} aria-label={t("Line changes")}>
          {(result as DiffLine[]).map((line, index) =>
            line.type === "same" ? null : (
              <li
                key={index}
                className={styles[line.type]}
                data-diff={line.type}
              >
                <span className={styles.sign}>
                  {line.type === "add" ? "+" : "−"}
                </span>
                {line.text}
              </li>
            ),
          )}
        </ul>
      )}
    </ModalSurface>
  );
}

function CsvResult({ diff }: { diff: CsvDiff }) {
  const t = useUiText();
  return (
    <div className={styles.csv}>
      {diff.addedRows + diff.removedRows > 0 ? (
        <p className={styles.summary}>
          {t("Rows: +{added} −{removed}", {
            added: String(diff.addedRows),
            removed: String(diff.removedRows),
          })}
        </p>
      ) : null}
      {diff.changes.length === 0 ? (
        <p className={styles.unavailable} role="status">
          {t("No cell changed.")}
        </p>
      ) : (
        <table className={styles.cells}>
          <thead>
            <tr>
              <th>{t("Cell")}</th>
              <th>{t("Older version")}</th>
              <th>{t("Newer version")}</th>
            </tr>
          </thead>
          <tbody>
            {diff.changes.map((change) => (
              <tr key={`${change.row}:${change.col}`} data-diff="change">
                <td>
                  {t("R{row}C{col}", {
                    row: String(change.row + 1),
                    col: String(change.col + 1),
                  })}
                </td>
                <td>{change.before}</td>
                <td>{change.after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
