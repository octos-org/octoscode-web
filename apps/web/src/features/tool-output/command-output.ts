/* oxlint-disable no-control-regex -- this module parses ANSI control codes. */
// N92: parse a command tool's output for display. Everything here derives
// from the real tool event text Core emits (stdout, a `--- stderr ---`
// separator, and a trailing `Exit code: N`), never from guessed line numbers.

/** The trailer Core's shell tool appends (shell.rs): "Exit code: N". */
const EXIT_TRAILER = /\n\nExit code: (-?\d+)\s*$/;
const STDERR_MARKER = "\n--- stderr ---\n";

export interface CommandOutputParts {
  /** Raw output text with the exit trailer removed (untouched otherwise). */
  text: string;
  /** Real exit code from the tool result trailer; absent when Core cut it. */
  exitCode: number | null;
  /** 0-based line index where the stderr section starts; -1 when absent. */
  stderrStart: number;
}

export function parseCommandOutput(raw: string): CommandOutputParts {
  const match = EXIT_TRAILER.exec(raw);
  const text = match ? raw.slice(0, match.index) : raw;
  const exitCode = match ? Number(match[1]) : null;
  const marker = text.indexOf(STDERR_MARKER);
  const stderrStart =
    marker === -1 ? -1 : text.slice(0, marker).split("\n").length;
  return { text, exitCode, stderrStart };
}

/**
 * Safe ANSI: SGR colour/emphasis codes become span classes; every other
 * escape sequence (OSC links, cursor control, charset switches) is dropped,
 * never executed. Output is token text + class only.
 */
const SGR_CLASS: Record<number, string> = {
  1: "bold",
  2: "dim",
  4: "underline",
  30: "fg-black",
  31: "fg-red",
  32: "fg-green",
  33: "fg-yellow",
  34: "fg-blue",
  35: "fg-magenta",
  36: "fg-cyan",
  37: "fg-white",
  90: "fg-bright-black",
  91: "fg-bright-red",
  92: "fg-bright-green",
  93: "fg-bright-yellow",
  94: "fg-bright-blue",
  95: "fg-bright-magenta",
  96: "fg-bright-cyan",
  97: "fg-bright-white",
};
const ESCAPE =
  /\x1b\[[0-9;]*m|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-9;?]*[A-Za-z]/g;

export interface AnsiToken {
  text: string;
  /** Present when the token carries SGR colour/emphasis. */
  tone?: string;
}

export function parseAnsi(line: string): AnsiToken[] {
  const tokens: AnsiToken[] = [];
  const active = new Set<string>();
  let last = 0;
  for (const match of line.matchAll(ESCAPE)) {
    if (match.index > last)
      tokens.push({
        text: line.slice(last, match.index),
        ...(active.size ? { tone: [...active].sort().join(" ") } : {}),
      });
    const sequence = match[0];
    if (/\x1b\[[0-9;]*m$/.test(sequence)) {
      const codes = sequence.slice(2, -1).split(";").map(Number);
      if (codes.length === 1 && codes[0] === 0) active.clear();
      for (const code of codes) {
        if (code === 0) {
          active.clear();
        } else if (code === 39) {
          for (const key of active) {
            if (key.startsWith("fg-")) active.delete(key);
          }
        } else if (SGR_CLASS[code]) {
          active.add(SGR_CLASS[code]!);
        }
      }
    }
    last = match.index + sequence.length;
  }
  if (last < line.length)
    tokens.push({
      text: line.slice(last),
      ...(active.size ? { tone: [...active].sort().join(" ") } : {}),
    });
  return tokens;
}

/**
 * Default fold: keep the first and last FOLD_LINES lines; the hidden middle
 * reports its exact line count. A failed command (non-zero exit) instead
 * keeps the tail wide open from the stderr section so the error shows.
 */
export const FOLD_LINES = 12;

export interface OutputFold {
  lines: string[];
  /** Folded middle range [start, end) when the output is long. */
  hiddenStart: number;
  hiddenEnd: number;
  hiddenCount: number;
}

export function foldOutput(
  parts: CommandOutputParts,
  failed: boolean,
): OutputFold {
  const lines = parts.text.split("\n");
  const threshold = FOLD_LINES * 2 + 4;
  if (lines.length <= threshold)
    return { lines, hiddenStart: 0, hiddenEnd: 0, hiddenCount: 0 };
  // Failed: keep the head short but open the whole stderr tail.
  if (failed && parts.stderrStart >= FOLD_LINES) {
    const hiddenEnd = parts.stderrStart;
    return {
      lines,
      hiddenStart: FOLD_LINES,
      hiddenEnd,
      hiddenCount: hiddenEnd - FOLD_LINES,
    };
  }
  return {
    lines,
    hiddenStart: FOLD_LINES,
    hiddenEnd: lines.length - FOLD_LINES,
    hiddenCount: lines.length - FOLD_LINES * 2,
  };
}
