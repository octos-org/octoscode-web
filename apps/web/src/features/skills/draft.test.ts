import { expect, it } from "vitest";
import {
  draftSkills,
  extractMentionedSkills,
  removeDraftSkills,
  removeMentionedSkill,
  setDraftSkill,
} from "./draft.ts";

it("keeps skill selection through a language change without editing the request", () => {
  const request = "Keep slide 2.\nAdd a closing note.";
  const draft = setDraftSkill(request, "pptx", "zh", true);
  expect(draftSkills(draft)).toEqual(["pptx"]);
  expect(setDraftSkill(draft, "pptx", "en", false)).toBe(request);
  const both = setDraftSkill(draft, "deep-research", "en", true);
  expect(draftSkills(both)).toEqual(["deep-research", "pptx"]);
  const updated = setDraftSkill(both, "pptx", "en", true);
  expect(setDraftSkill(updated, "pptx", "en", false)).toBe(
    setDraftSkill(request, "deep-research", "en", true),
  );
});

it("removes only explicit skill lines while keeping the rest of the request", () => {
  const content = "Use the color matching skill.\n\nKeep slide 2.";
  const draft = "Use the deep-research skill.\n使用「pptx」技能。\n" + content;
  expect(draftSkills(draft)).toEqual(["deep-research", "pptx"]);
  expect(removeDraftSkills(draft)).toBe(content);
});

it("extracts and removes inline @skill mentions without matching emails or unknown words", () => {
  const installed = new Set(["feishu", "hunter-se", "pptx"]);
  const prompt =
    "帮我用@feishu查日程，联系 user@feishu.cn 并让 @hunter-se 前进 1 米，忽略 @unknown 和 @\"README.md\"";
  expect(extractMentionedSkills(prompt, installed)).toEqual([
    "feishu",
    "hunter-se",
  ]);
  expect(removeMentionedSkill("请用 @feishu 查一下日程", "feishu")).toBe(
    "请用 查一下日程",
  );
});
