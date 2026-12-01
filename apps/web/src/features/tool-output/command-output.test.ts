import { describe, expect, it } from "vitest";
import {
  FOLD_LINES,
  foldOutput,
  parseAnsi,
  parseCommandOutput,
} from "./command-output.ts";

const longOk = Array.from({ length: 60 }, (_, i) => `line ${i + 1}`).join("\n");

describe("command output (N92)", () => {
  it("reads the exit trailer and stderr marker from the real tool text", () => {
    const parsed = parseCommandOutput(
      "out line\n--- stderr ---\nboom\n\nExit code: 1",
    );
    expect(parsed.exitCode).toBe(1);
    expect(parsed.text).toBe("out line\n--- stderr ---\nboom");
    expect(parsed.stderrStart).toBe(1);
    expect(parseCommandOutput("plain").exitCode).toBeNull();
  });

  it("folds long output head+tail with the exact hidden count", () => {
    const fold = foldOutput(parseCommandOutput(longOk), false);
    expect(fold.hiddenCount).toBe(60 - FOLD_LINES * 2);
    expect(fold.lines[0]).toBe("line 1");
    expect(fold.lines[fold.hiddenEnd]).toBe(`line ${60 - FOLD_LINES + 1}`);
  });

  it("keeps short output unfolded and opens a failed tail at stderr", () => {
    expect(foldOutput(parseCommandOutput("a\nb"), false).hiddenCount).toBe(0);
    const failed = foldOutput(
      parseCommandOutput(`${longOk}\n--- stderr ---\nboom`),
      true,
    );
    expect(failed.hiddenEnd).toBe(60); // stderr section onward stays open
  });

  it("keeps safe SGR colours and strips links and control sequences", () => {
    expect(parseAnsi("\x1b[31mred\x1b[0m plain")).toEqual([
      { text: "red", tone: "fg-red" },
      { text: " plain" },
    ]);
    // OSC hyperlink and cursor moves never become markup or motion.
    expect(
      parseAnsi("\x1b]8;;https://evil.example\x07link\x1b]8;;\x07\x1b[2Jsafe"),
    ).toEqual([{ text: "link" }, { text: "safe" }]);
  });
});
