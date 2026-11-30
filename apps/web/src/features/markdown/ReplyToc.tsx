import { ChevronDownIcon } from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import type { MarkdownHeading } from "./markdown-headings.ts";
import styles from "./ReplyToc.module.css";

export function ReplyToc({
  headings,
}: {
  headings: readonly MarkdownHeading[];
}) {
  const t = useUiText();

  const jumpToHeading = (heading: MarkdownHeading) => {
    const target = document.getElementById(heading.id);
    if (!target) return;
    target.scrollIntoView({ block: "start", behavior: "auto" });
    target.focus({ preventScroll: true });
  };

  return (
    <details className={styles.toc} data-reply-toc="">
      <summary className={styles.summary}>
        <span className={styles.title}>{t("Contents")}</span>
        <span className={styles.count}>
          {t("{count} sections", { count: headings.length })}
        </span>
        <ChevronDownIcon size={14} className={styles.chevron} />
      </summary>
      <nav className={styles.nav} aria-label={t("Reply table of contents")}>
        <ol className={styles.list}>
          {headings.map((heading) => (
            <li key={heading.id}>
              <button
                type="button"
                className={styles.item}
                data-toc-depth={heading.depth}
                data-toc-jump={heading.id}
                onClick={() => jumpToHeading(heading)}
              >
                {heading.text}
              </button>
            </li>
          ))}
        </ol>
      </nav>
    </details>
  );
}
