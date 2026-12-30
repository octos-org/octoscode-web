import type { UiLanguage } from "../preferences/model.ts";

// Composer instructions remain editable and may outlive the language that
// produced them, including when a draft is restored in another tab.
const wording = {
  en: ["Use the ", " skill."],
  zh: ["使用「", "」技能。"],
} as const satisfies Record<UiLanguage, readonly [string, string]>;

function skillName(line: string): string | undefined {
  const text = line.trim();
  for (const [start, end] of Object.values(wording)) {
    if (text.startsWith(start) && text.endsWith(end)) {
      const name = text.slice(start.length, -end.length).trim();
      // Match the skill identifiers accepted by the server, not arbitrary prose.
      return /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(name) ? name : undefined;
    }
  }
}

export function draftSkills(text: string): string[] {
  const names = text.split("\n").map(skillName);
  return [...new Set(names.filter((name) => name !== undefined))];
}

export function removeDraftSkills(text: string): string {
  return text
    .split("\n")
    .filter((line) => !skillName(line))
    .join("\n");
}

export function setDraftSkill(
  text: string,
  name: string,
  language: UiLanguage,
  enabled: boolean,
): string {
  const lines = text.split("\n").filter((line) => skillName(line) !== name);
  if (enabled) {
    const [start, end] = wording[language];
    lines.unshift(start + name + end);
  }
  return lines.join("\n");
}
