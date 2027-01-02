import type { InstalledSkill } from "@octos-org/octospace-client/skills";
import type { DiscoveryEntry } from "./registry.ts";

export type SkillFeatureId =
  | "robotics"
  | "office"
  | "media"
  | "collaboration"
  | "research"
  | "engineering"
  | "other";

export interface SkillFeatureMeta {
  id: SkillFeatureId;
  label: string;
  description: string;
}

export const SKILL_FEATURES: readonly SkillFeatureMeta[] = [
  {
    id: "robotics",
    label: "Robotics",
    description: "Dora, ROS 2, ARP SDK, mobile bases & robot arms",
  },
  {
    id: "office",
    label: "Office & Docs",
    description: "Documents, spreadsheets, PDFs, slides & editorial layout",
  },
  {
    id: "media",
    label: "Media & Creative",
    description: "Video, audio, motion graphics, UI/raster/vector design",
  },
  {
    id: "collaboration",
    label: "Apps & Services",
    description: "Feishu/Lark, WeCom, WeChat MP, Google Workspace & SaaS",
  },
  {
    id: "research",
    label: "Web & Research",
    description: "Deep research, web crawling & search workflows",
  },
  {
    id: "engineering",
    label: "Dev & Frontend",
    description: "GitHub, React/Vercel, CI/CD & engineering playbooks",
  },
  {
    id: "other",
    label: "Other",
    description: "Custom and general-purpose skills",
  },
] as const;

export interface SkillCategoryContext {
  extensions?: readonly { name: string; skills: readonly string[] }[];
  registryEntries?: readonly DiscoveryEntry[] | null;
}

export interface GroupedSkills {
  feature: SkillFeatureMeta;
  skills: InstalledSkill[];
}

const ROBOTICS_RE =
  /\b(robot|robotics|dora|ros2|arp|hunter-?se|tracer-?mini|rebot|so-?arm|so101|unitree|ur5e|nav-?base|manipulation|navigation)\b/i;
const OFFICE_RE =
  /\b(office|wordcraft|gridcraft|pdfcraft|deckcraft|designcraft|pptx|docx|xlsx|pdf|spreadsheet|editorial|presentation|slide)\b/i;
const MEDIA_RE =
  /\b(filmcraft|soundcraft|effectcraft|figcraft|photocraft|vectorcraft|explainthis|youtube|video|audio|motion|raster|vector|svg|illustrat|podcast)\b/i;
const COLLAB_RE =
  /\b(feishu|lark|wecom|wechat|gmail|google-workspace|calendar|bitable|slack|notion|dropbox|medium|mail|im|oa)\b/i;
const RESEARCH_RE = /\b(deep-research|deep-crawl|research|crawl|scrape|search)\b/i;
const ENGINEERING_RE =
  /\b(github|react|vercel|frontend|typescript|rust|composition-patterns|web-design-guidelines|writing-guidelines|code-review|ci|pr)\b/i;

function fromExtensionName(extName: string): SkillFeatureId | null {
  switch (extName.trim().toLowerCase()) {
    case "office":
      return "office";
    case "media":
    case "creative":
    case "voice":
      return "media";
    case "web-tools":
      return "research";
    case "channels":
      return "collaboration";
    default:
      return null;
  }
}

export function classifySkillFeature(
  skill: InstalledSkill,
  ctx?: SkillCategoryContext,
): SkillFeatureId {
  const lowerName = skill.name.trim().toLowerCase();

  // 1. Official extension ownership is authoritative.
  if (ctx?.extensions) {
    for (const ext of ctx.extensions) {
      if (ext.skills.some((s) => s.trim().toLowerCase() === lowerName)) {
        const mapped = fromExtensionName(ext.name);
        if (mapped) return mapped;
      }
    }
  }

  // 2. Hub registry package membership (e.g. octos-robot-skills, vercel-agent-skills).
  if (ctx?.registryEntries) {
    for (const entry of ctx.registryEntries) {
      if (entry.kind !== "skill") continue;
      const matchesEntry =
        entry.name.trim().toLowerCase() === lowerName ||
        entry.skills.some((s) => s.trim().toLowerCase() === lowerName);
      if (!matchesEntry) continue;
      const hay = `${entry.name} ${entry.repo} ${entry.description}`;
      if (ROBOTICS_RE.test(hay)) return "robotics";
      if (COLLAB_RE.test(hay)) return "collaboration";
      if (ENGINEERING_RE.test(hay)) return "engineering";
      if (MEDIA_RE.test(hay)) return "media";
      if (OFFICE_RE.test(hay)) return "office";
      if (RESEARCH_RE.test(hay)) return "research";
    }
  }

  // 3. Name + description + sourceRepo heuristics.
  const text = `${skill.name} ${skill.description ?? ""} ${skill.sourceRepo ?? ""}`;
  if (ROBOTICS_RE.test(text)) return "robotics";
  if (OFFICE_RE.test(text)) return "office";
  if (MEDIA_RE.test(text)) return "media";
  if (COLLAB_RE.test(text)) return "collaboration";
  if (RESEARCH_RE.test(text)) return "research";
  if (ENGINEERING_RE.test(text)) return "engineering";
  return "other";
}

export function groupSkillsByFeature(
  skills: readonly InstalledSkill[],
  ctx?: SkillCategoryContext,
): GroupedSkills[] {
  const buckets = new Map<SkillFeatureId, InstalledSkill[]>();
  for (const skill of skills) {
    const id = classifySkillFeature(skill, ctx);
    const list = buckets.get(id);
    if (list) {
      list.push(skill);
    } else {
      buckets.set(id, [skill]);
    }
  }
  const out: GroupedSkills[] = [];
  for (const feature of SKILL_FEATURES) {
    const list = buckets.get(feature.id);
    if (list && list.length > 0) {
      out.push({ feature, skills: list });
    }
  }
  return out;
}
