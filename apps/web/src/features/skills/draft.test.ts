import { expect, it } from "vitest";
import { draftSkills, removeDraftSkills, setDraftSkill } from "./draft.ts";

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
