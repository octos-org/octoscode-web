import { describe, expect, it, vi } from "vitest";
import { createSkillCommands } from "./skills.ts";
import { APPUI_SKILL_METHODS } from "./skill-methods.ts";
import { makeCaps } from "./caps.test-fixture.ts";

const slimCaps = makeCaps({
  methods: [
    APPUI_SKILL_METHODS.SLIM_LIST,
    APPUI_SKILL_METHODS.SLIM_INSTALL,
    APPUI_SKILL_METHODS.SLIM_REMOVE,
  ],
});

describe("createSkillCommands.installFromSource", () => {
  it("installs multi-skill bundles via slim skill/install with optional rev", async () => {
    const request = vi.fn(async () => ({
      skill: {
        name: "hunter-se",
        path: "/data/skills/hunter-se/SKILL.md",
        description: "AgileX Hunter SE",
      },
      skills: [
        {
          name: "hunter-se",
          path: "/data/skills/hunter-se/SKILL.md",
          description: "AgileX Hunter SE",
        },
        {
          name: "tracer-mini",
          path: "/data/skills/tracer-mini/SKILL.md",
          description: "AgileX Tracer Mini",
        },
      ],
    }));

    const commands = createSkillCommands({ request }, "local", slimCaps);
    const installed = await commands.installFromSource({
      source: "octos-org/octos-robot-skills",
      rev: "11ad176380ebd2a343d9dd36f2e1f953d84be295",
    });

    expect(request).toHaveBeenCalledWith(APPUI_SKILL_METHODS.SLIM_INSTALL, {
      source: "octos-org/octos-robot-skills",
      rev: "11ad176380ebd2a343d9dd36f2e1f953d84be295",
    });
    expect(installed.map((s) => s.name)).toEqual(["hunter-se", "tracer-mini"]);
    expect(installed[0]?.description).toBe("AgileX Hunter SE");
  });
});
