import {
  lazy,
  Suspense,
  useContext,
  useDeferredValue,
  useMemo,
  type ComponentProps,
} from "react";
import { hasMath } from "./math.ts";
import { prepareStreamingMarkdown } from "./streaming-fence.ts";
import ReactMarkdown, {
  type Components,
  type Options,
  type UrlTransform,
} from "react-markdown";
import { cachedMarkdown } from "./markdown-cache.ts";
import remarkGfm from "remark-gfm";
import "./markdown.css";
import { useUiText } from "../preferences/ui-text.tsx";

import { MarkdownLink } from "./MarkdownLink.tsx";
import { MarkdownImage } from "./MarkdownImage.tsx";
import { ReplyToc } from "./ReplyToc.tsx";
import {
  createRehypeHeadingIds,
  extractMarkdownHeadings,
  shouldShowReplyToc,
} from "./markdown-headings.ts";
import { AttachmentAccessContext } from "../timeline/attachment-access.ts";
import { CitationContext } from "../notebook/citation-context.ts";
import { decorateCitationChildren } from "../notebook/citation-text.tsx";

const CodeBlock = lazy(() =>
  import("./CodeBlock.tsx").then((module) => ({ default: module.CodeBlock })),
);

interface MarkdownBodyProps {
  text: string;
  streaming?: boolean;
  /** When set on settled replies with multiple headings, renders a collapsible TOC. */
  tocScopeId?: string | undefined;
}

// Model-authored external URLs never reach a raw <img>; MarkdownImage resolves
// only authorized workspace files via AttachmentAccessContext and keeps all
// other image URLs inert.
export const safeUrlTransform: UrlTransform = (url, key, node) =>
  (key === "href" && node.tagName === "a") ||
  (key === "src" && node.tagName === "img")
    ? url
    : "";

function extractCodeText(node: unknown): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractCodeText).join("");
  if (typeof node === "object" && "props" in node) {
    const props = (node as { props?: { children?: unknown } }).props;
    return extractCodeText(props?.children);
  }
  return "";
}

export const markdownComponents: Components = {
  a({ href, children }) {
    return <MarkdownLink href={href ?? ""}>{children}</MarkdownLink>;
  },
  img({ src, alt }) {
    return <MarkdownImage src={src} alt={alt} />;
  },
  input({ type, checked, ...props }) {
    if (type !== "checkbox") return <input type={type} {...props} />;
    return <TaskCheckbox checked={checked} {...props} />;
  },
  pre({ children }) {
    return <>{children}</>;
  },
  code({ className, children }) {
    const language = /language-([^\s]+)/.exec(className ?? "")?.[1];
    const value = extractCodeText(children);
    if (language || value.includes("\n")) {
      return (
        <Suspense
          fallback={
            <pre className="md-code-plain">
              <code>{value}</code>
            </pre>
          }
        >
          <CodeBlock code={value} {...(language ? { language } : {})} />
        </Suspense>
      );
    }
    return <code>{children}</code>;
  },
  table({ children }) {
    return (
      <div className="md-table-scroll" tabIndex={0}>
        <table>{children}</table>
      </div>
    );
  },
};

/**
 * The components used while a reply is still streaming. Identical, except that
 * a code block renders as the plain block `CodeBlock` shows while loading, not
 * the syntax-highlighted one: highlighting re-tokenises the whole block, and
 * doing that on every streamed token is the expensive part of live rendering.
 * The finished reply is highlighted once, when the turn completes.
 */
function TaskCheckbox({ checked, ...props }: ComponentProps<"input">) {
  const t = useUiText();
  return (
    <input
      type="checkbox"
      checked={checked}
      {...props}
      aria-label={checked ? t("Completed task") : t("Incomplete task")}
    />
  );
}

const streamingComponents: Components = {
  ...markdownComponents,
  code({ className, children }) {
    const language = /language-([^\s]+)/.exec(className ?? "")?.[1];
    const value = extractCodeText(children);
    if (language || value.includes("\n")) {
      return (
        <pre className="md-code-plain">
          <code>{value}</code>
        </pre>
      );
    }
    return <code>{children}</code>;
  },
};

/** KaTeX and its fonts load only for a message that actually carries math. */
const MathMarkdown = lazy(() =>
  import("./MathMarkdown.tsx").then((module) => ({
    default: module.MathMarkdown,
  })),
);

function PlainMarkdown({
  text,
  components = markdownComponents,
  rehypePlugins,
  cacheAs,
}: {
  text: string;
  components?: Components;
  rehypePlugins?: Options["rehypePlugins"];
  /** A finished reply: names this renderer's settings for the parse cache. */
  cacheAs?: string;
}) {
  const options = {
    remarkPlugins: [remarkGfm],
    ...(rehypePlugins ? { rehypePlugins } : {}),
    components,
    urlTransform: safeUrlTransform,
    children: text,
  };
  return cacheAs === undefined ? (
    <ReactMarkdown {...options} />
  ) : (
    cachedMarkdown(`plain:${cacheAs}`, options)
  );
}

export function MarkdownBody({
  workspaceLinks,
  ...props
}: MarkdownBodyProps & { workspaceLinks?: boolean }) {
  const access = useContext(AttachmentAccessContext);
  return (
    <AttachmentAccessContext.Provider value={workspaceLinks ? access : null}>
      <MarkdownContent {...props} />
    </AttachmentAccessContext.Provider>
  );
}

function MarkdownContent({
  text,
  streaming = false,
  tocScopeId,
}: MarkdownBodyProps) {
  const { citations, onSelectCitation } = useContext(CitationContext);
  const citedComponents = useMemo<Components | undefined>(() => {
    if (!citations.length) return undefined;
    const decorate = (
      children: Parameters<typeof decorateCitationChildren>[0],
    ) => decorateCitationChildren(children, citations, onSelectCitation);
    return {
      ...markdownComponents,
      p({ children }) {
        return <p>{decorate(children)}</p>;
      },
      li({ children }) {
        return <li>{decorate(children)}</li>;
      },
      td({ children }) {
        return <td>{decorate(children)}</td>;
      },
      th({ children }) {
        return <th>{decorate(children)}</th>;
      },
      blockquote({ children }) {
        return <blockquote>{decorate(children)}</blockquote>;
      },
      h1({ children, ...rest }) {
        return <h1 {...rest}>{decorate(children)}</h1>;
      },
      h2({ children, ...rest }) {
        return <h2 {...rest}>{decorate(children)}</h2>;
      },
      h3({ children, ...rest }) {
        return <h3 {...rest}>{decorate(children)}</h3>;
      },
      h4({ children, ...rest }) {
        return <h4 {...rest}>{decorate(children)}</h4>;
      },
      h5({ children, ...rest }) {
        return <h5 {...rest}>{decorate(children)}</h5>;
      },
      h6({ children, ...rest }) {
        return <h6 {...rest}>{decorate(children)}</h6>;
      },
    };
  }, [citations, onSelectCitation]);
  // Reparsing on every token would compete with the stream itself. A deferred
  // value lets React render the markdown at low priority and skip stale
  // intermediate texts, so a long reply keeps flowing while it formats.
  const deferredText = useDeferredValue(text);
  const headings = useMemo(
    () =>
      !streaming && tocScopeId ? extractMarkdownHeadings(text, tocScopeId) : [],
    [streaming, text, tocScopeId],
  );
  const showToc = Boolean(
    !streaming && tocScopeId && shouldShowReplyToc(text, headings),
  );
  const headingPlugins = useMemo(
    () =>
      showToc && tocScopeId
        ? ([createRehypeHeadingIds(tocScopeId)] as Options["rehypePlugins"])
        : undefined,
    [showToc, tocScopeId],
  );
  if (streaming) {
    // Rendered as markdown as it arrives, not held back as raw text until the
    // turn ends. Two things wait for the finished reply: math, since a
    // half-written `$…` cannot be typeset, and syntax highlighting (see
    // streamingComponents). An unclosed inline marker such as a trailing `**`
    // is hidden until its closer arrives, so raw Markdown punctuation never
    // flashes in the response.
    return (
      <div className="markdown-body">
        <PlainMarkdown
          text={prepareStreamingMarkdown(deferredText)}
          components={streamingComponents}
        />
      </div>
    );
  }
  // Heading ids depend on the reply's scope when its contents are shown.
  const cacheAs = citedComponents
    ? undefined
    : showToc && tocScopeId
      ? `toc:${tocScopeId}`
      : "";
  return (
    <div className="markdown-body">
      {showToc ? <ReplyToc headings={headings} /> : null}
      {hasMath(text) ? (
        // Until the math chunk resolves the same text renders unformatted
        // rather than blank, so a reply is never briefly missing.
        <Suspense
          fallback={
            <PlainMarkdown
              text={text}
              components={citedComponents ?? markdownComponents}
              rehypePlugins={headingPlugins}
              {...(cacheAs !== undefined ? { cacheAs } : {})}
            />
          }
        >
          <MathMarkdown
            text={text}
            components={citedComponents ?? markdownComponents}
            extraRehypePlugins={headingPlugins}
            {...(cacheAs !== undefined ? { cacheAs } : {})}
          />
        </Suspense>
      ) : (
        <PlainMarkdown
          text={text}
          components={citedComponents ?? markdownComponents}
          rehypePlugins={headingPlugins}
          {...(cacheAs !== undefined ? { cacheAs } : {})}
        />
      )}
    </div>
  );
}
