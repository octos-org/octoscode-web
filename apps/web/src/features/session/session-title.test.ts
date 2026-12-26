import { describe, expect, it } from "vitest";
import {
  isPlaceholderSessionTitle,
  meaningfulSessionTitle,
  sessionTitleFromPrompt,
} from "./session-title.ts";

describe("session-title helpers", () => {
  it("treats server default placeholders as unset so conversation titles take over", () => {
    expect(isPlaceholderSessionTitle("New Session")).toBe(true);
    expect(isPlaceholderSessionTitle("  new chat ")).toBe(true);
    expect(isPlaceholderSessionTitle("新会话")).toBe(true);
    expect(meaningfulSessionTitle("New Session")).toBeNull();
    expect(meaningfulSessionTitle("潘张欣离岸信托个税事件：事实核查")).toBe(
      "潘张欣离岸信托个税事件：事实核查",
    );
    expect(sessionTitleFromPrompt("First line\nSecond line")).toBe(
      "First line",
    );
  });
});
