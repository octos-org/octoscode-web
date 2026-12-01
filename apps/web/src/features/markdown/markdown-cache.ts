import type { ReactElement } from "react";
import Markdown, { type Options } from "react-markdown";

/**
 * N89: rendered markdown by renderer and text. `Markdown` is a pure, hook-free
 * function of its options, so a finished reply is parsed once instead of on
 * every render and remount; switching modes or themes, or opening Settings,
 * used to re-parse every visible reply. Streaming text is never cached.
 * Least recently used goes first; very large texts are not kept.
 */
const LIMIT = 300;
const LARGEST = 200_000;
const rendered = new Map<string, ReactElement>();

export function cachedMarkdown(
  renderer: string,
  options: Options & { children: string },
): ReactElement {
  if (options.children.length > LARGEST) return Markdown(options);
  const key = `${renderer}\u0000${options.children}`;
  const hit = rendered.get(key);
  if (hit) {
    rendered.delete(key);
    rendered.set(key, hit);
    return hit;
  }
  const element = Markdown(options);
  rendered.set(key, element);
  if (rendered.size > LIMIT) rendered.delete(rendered.keys().next().value!);
  return element;
}
