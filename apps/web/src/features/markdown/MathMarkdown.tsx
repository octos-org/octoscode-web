/**
 * The math-capable renderer: plain markdown plus `$…$` / `$$…$$` / `\(…\)`
 * through KaTeX. Split out of MarkdownBody so the KaTeX stylesheet, fonts and
 * plugin code stay out of the transcript chunk every session loads.
 */
import ReactMarkdown, { type Components, type Options } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { markdownComponents, safeUrlTransform } from "./MarkdownBody.tsx";
import { cachedMarkdown } from "./markdown-cache.ts";

export function MathMarkdown({
  text,
  components = markdownComponents,
  extraRehypePlugins,
  cacheAs,
}: {
  text: string;
  components?: Components;
  extraRehypePlugins?: Options["rehypePlugins"];
  /** A finished reply: names this renderer's settings for the parse cache. */
  cacheAs?: string;
}) {
  const rehypePlugins: NonNullable<Options["rehypePlugins"]> = [
    // Model-authored text is untrusted: never expand \\href or \\url, and
    // render an invalid expression as its source instead of throwing away
    // the whole message.
    [rehypeKatex, { trust: false, strict: false, throwOnError: false }],
    ...(extraRehypePlugins ?? []),
  ];
  const options = {
    remarkPlugins: [remarkGfm, remarkMath],
    rehypePlugins,
    components,
    urlTransform: safeUrlTransform,
    children: text,
  };
  return cacheAs === undefined ? (
    <ReactMarkdown {...options} />
  ) : (
    cachedMarkdown(`math:${cacheAs}`, options)
  );
}
