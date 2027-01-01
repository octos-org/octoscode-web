import { describe, expect, it } from "vitest";
import type { InstalledSkill } from "@octos-org/octospace-client/skills";
import {
  classifySkillFeature,
  groupSkillsByFeature,
} from "./skill-categories.ts";

function skill(name: string, description: string | null = null): InstalledSkill {
  return {
    name,
    description,
    version: null,
    toolCount: 0,
    sourceRepo: null,
    sourceCommit: null,
    reviewedAt: null,
    artifactSha256: null,
  };
}

describe("skill-categories", () => {
  it("groups robotics, office, media, collaboration, research, and engineering skills", () => {
    const list = [
      skill("hunter-se", "AgileX Hunter SE mobile robot"),
      skill("so101-calibration", "SO-101 arm calibration"),
      skill("ur5e", "UR5e arm"),
      skill("pptx", "Presentation deck authoring"),
      skill("wordcraft", "Pure-Rust WordCraft DOCX"),
      skill("filmcraft", "Pure-Rust FilmCraft nonlinear video editor"),
      skill("feishu", "Feishu / Lark OpenAPI MCP workflow"),
      skill("wecom", "Enterprise WeChat workflow"),
      skill("deep-research", "Start new research with workflow_run"),
      skill("github", "GitHub PR and CI workflow"),
      skill("my-custom-notes", "Personal note formatting"),
    ];

    expect(classifySkillFeature(list[0]!)).toBe("robotics");
    expect(classifySkillFeature(list[1]!)).toBe("robotics");
    expect(classifySkillFeature(list[2]!)).toBe("robotics");
    expect(classifySkillFeature(list[3]!)).toBe("office");
    expect(classifySkillFeature(list[5]!)).toBe("media");
    expect(classifySkillFeature(list[6]!)).toBe("collaboration");
    expect(classifySkillFeature(list[8]!)).toBe("research");
    expect(classifySkillFeature(list[9]!)).toBe("engineering");
    expect(classifySkillFeature(list[10]!)).toBe("other");

    const grouped = groupSkillsByFeature(list);
    expect(grouped.map((g) => [g.feature.id, g.skills.length])).toEqual([
      ["robotics", 3],
      ["office", 2],
      ["media", 1],
      ["collaboration", 2],
      ["research", 1],
      ["engineering", 1],
      ["other", 1],
    ]);
  });
});
