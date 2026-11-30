/*
 * Adapted from DeepSeek Harness ui-primitives/CodeBlock.tsx.
 * Source revision: b150a551b8d465e31e418e1b2eaf5e79bbb7d28e
 * Copyright (c) 2026 DeepSeek. Licensed under the MIT License.
 * See THIRD_PARTY_NOTICES.md.
 */

import { useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { ReplyCodeMode } from "./reply-code-mode.ts";
import { requestCodeHighlight } from "./code-highlight.ts";
import { useUiText } from "../preferences/ui-text.tsx";

interface CodeBlockProps {
  code: string;
  language?: string;
}

// In a shell script a prompt-looking line can be literal data. Only strip
// prompts from a declared transcript or one that starts at a shell prompt.
function clipboardText(source: string, language?: string): string {
  switch (language?.toLowerCase()) {
    case "sh":
    case "shell":
    case "shellscript":
    case "bash":
    case "zsh":
      return source
        .split("\n")
        .find((line) => line.trim())
        ?.startsWith("$ ")
        ? source.replace(/^\$ /gm, "")
        : source;
    case "console":
    case "shell-session":
    case "shellsession":
      return source.replace(/^\$ /gm, "");
    case "pycon":
    case "python-repl":
      return source.replace(/^(?:>>> |\.\.\. )/gm, "");
    default:
      return source;
  }
}

export function CodeBlock({ code, language }: CodeBlockProps) {
  const t = useUiText();
  const mode = useContext(ReplyCodeMode);
  const codeId = useId();
  const [numbered, setNumbered] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const blockRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const block = blockRef.current!;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { root: block.closest(".conversation-scroll"), rootMargin: "200px 0px" },
    );
    observer.observe(block);
    return () => observer.disconnect();
  }, []);
  const trimmed = code.endsWith("\n") ? code.slice(0, -1) : code;
  const lineCount = useMemo(
    () => (mode ? trimmed.split("\n").length : 0),
    [trimmed, mode],
  );
  const canCollapse = mode === "code" && lineCount >= 20;
  const folded = canCollapse && collapsed;
  const [highlight, setHighlight] = useState<{
    code: string;
    language: string;
    html: string;
  }>();
  useEffect(() => {
    if (!visible || !language) return;
    return requestCodeHighlight({
      code: trimmed,
      language,
      receive: (html) => {
        if (html) setHighlight({ code: trimmed, language, html });
      },
    });
  }, [trimmed, language, visible]);
  const html =
    highlight?.code === trimmed && highlight.language === language
      ? highlight.html
      : undefined;
  const [copied, setCopied] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    },
    [],
  );

  const copy = async () => {
    if (copied || copying) return;
    setCopying(true);
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(
        mode ? clipboardText(trimmed, language) : trimmed,
      );
      setCopied(true);
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
      resetTimerRef.current = window.setTimeout(() => {
        resetTimerRef.current = null;
        setCopied(false);
      }, 1_000);
    } catch {
      setCopyError(true);
    } finally {
      setCopying(false);
    }
  };

  return (
    <div ref={blockRef} className="md-code-block">
      <div className="md-code-banner">
        <span>{language ?? t("text")}</span>
        <div className="md-code-actions">
          {mode && (
            <button
              type="button"
              aria-pressed={numbered}
              onClick={() => setNumbered(!numbered)}
            >
              {t("Line numbers")}
            </button>
          )}
          {canCollapse && (
            <button
              type="button"
              aria-expanded={!collapsed}
              aria-controls={codeId}
              onClick={() => setCollapsed(!collapsed)}
            >
              {collapsed ? t("Expand code") : t("Collapse code")}
            </button>
          )}
          <button
            type="button"
            onClick={() => void copy()}
            disabled={copying}
            aria-label={t("Copy code block")}
          >
            {copied ? t("Copied") : t("Copy")}
          </button>
        </div>
      </div>
      {copyError ? (
        <div className="md-copy-error" role="alert">
          {t("Could not copy. Select the code to copy it, or try again.")}
        </div>
      ) : null}
      <pre
        id={codeId}
        hidden={folded}
        aria-hidden={folded || undefined}
        data-numbered={mode && numbered ? true : undefined}
        className={
          html ? "shiki shiki-bg shiki-color-foreground" : "md-code-plain"
        }
        tabIndex={0}
      >
        {mode && numbered && (
          <span className="md-code-line-numbers" aria-hidden="true">
            {Array.from({ length: lineCount }, (_, i) => i + 1).join("\n")}
          </span>
        )}
        {html ? (
          <code dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <code>{trimmed}</code>
        )}
      </pre>
    </div>
  );
}
