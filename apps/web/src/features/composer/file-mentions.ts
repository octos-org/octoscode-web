// The quoted relative path travels as ordinary prompt text. JSON quoting
// keeps spaces and quotes reversible when the transcript is hydrated again.
export function mentionAtCaret(text: string, start: number, end: number) {
  if (start !== end || /^\s*[!/]/.test(text)) return null;
  const match =
    /(?:^|[\s([{，。；：、（\p{Script=Han}])@([^\s@"，。；：、（）,;!?()]*)$/u.exec(
      text.slice(0, start),
    );
  if (!match) return null;
  const query = match[1]!;
  const tail = /^[^\s@"，。；：、（）,;!?()]*/u.exec(text.slice(end))![0];
  return { start: start - query.length - 1, end: end + tail.length, query };
}

export function fileMentionParts(text: string) {
  const parts: { text: string; path?: string }[] = [];
  let start = 0;
  // Only the explicit quoted syntax denotes a file. @people and emails stay text.
  for (const match of text.matchAll(
    /(?:^|(?<=[\s([{，。；：、（\p{Script=Han}]))@("(?:[^"\\\r\n]|\\.)*")/gu,
  )) {
    let path: string;
    try {
      path = JSON.parse(match[1]!);
    } catch {
      continue; // An ordinary quoted piece of prose can contain an invalid escape.
    }
    if (
      !path ||
      path.startsWith("/") ||
      path.includes("\\") ||
      /^[A-Za-z]:/.test(path) ||
      path.split("/").includes("..")
    )
      continue;
    if (match.index > start)
      parts.push({ text: text.slice(start, match.index) });
    parts.push({ text: match[0], path });
    start = match.index + match[0].length;
  }
  if (start < text.length) parts.push({ text: text.slice(start) });
  return parts;
}
