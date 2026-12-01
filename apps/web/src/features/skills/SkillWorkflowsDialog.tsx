import { useEffect, useState, type ComponentProps } from "react";
import {
  APPUI_INVENTORY_METHODS,
  APPUI_SKILL_METHODS,
  supportsMethod,
} from "@octos-org/octoscode-client/protocol";
import type { SkillPackage } from "@octos-org/octoscode-client/skills";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { SitePresetPicker } from "./SitePresetPicker.tsx";
import { SkillsDialog } from "./SkillsDialog.tsx";
import { skillErrorText } from "./install-review.ts";
import styles from "./SkillsDialog.module.css";

const workflows = {
  "News brief": {
    tools: { news: "news_fetch" },
    prompt:
      "Use news_fetch to write a news brief on [topic], with dates and links to the sources.",
  },
  "Weather card": {
    tools: { weather: "get_weather" },
    prompt: "Use get_weather to make a current weather card for [city].",
  },
  "Research report": {
    tools: { "deep-search": "search", "deep-crawl": "deep_crawl" },
    prompt:
      "Research [question] using search and check the linked sources with deep_crawl. Write a report with citations.",
  },
} as const;

type Workflow = keyof typeof workflows;
type Props = ComponentProps<typeof SkillsDialog> & {
  sessionId: string;
  onDraft: (text: string) => void;
};
type Source = NonNullable<Props["initialSource"]>;

export function SkillWorkflowsDialog(props: Props) {
  const t = useUiText();
  const [workflow, setWorkflow] = useState<Workflow | "Build a website">(
    "News brief",
  );
  const [source, setSource] = useState<Source | null>(null);
  const [revision, setRevision] = useState(0);

  if (source)
    return (
      <SkillsDialog
        {...props}
        initialSource={source}
        onClose={() => setSource(null)}
      />
    );

  return (
    <ModalSurface
      backdropClassName={styles.backdrop!}
      dialogClassName={styles.dialog!}
      labelledBy="skill-workflows"
      onEscape={props.onClose}
    >
      <header className={styles.header}>
        <h2 id="skill-workflows">{t("Skill workflows")}</h2>
        <button type="button" onClick={props.onClose}>
          {t("Close")}
        </button>
      </header>
      <p className={styles.scope}>
        {t("Server Profile:")} {props.profileId}
      </p>
      <label>
        {t("Workflow")}{" "}
        <select
          value={workflow}
          onChange={(event) =>
            setWorkflow(event.target.value as typeof workflow)
          }
        >
          {[...Object.keys(workflows), "Build a website"].map((name) => (
            <option key={name} value={name}>
              {t(name)}
            </option>
          ))}
        </select>
      </label>
      {workflow === "Build a website" ? (
        <SitePresetPicker
          key={revision}
          client={props.client}
          profileId={props.profileId}
          capabilities={props.capabilities}
          onDraft={props.onDraft}
        />
      ) : (
        <WorkflowSkills
          key={workflow + revision}
          {...props}
          workflow={workflow}
          onReview={setSource}
        />
      )}
      <button type="button" onClick={() => setRevision((n) => n + 1)}>
        {t("Refresh skills")}
      </button>
    </ModalSurface>
  );
}

function WorkflowSkills({
  client,
  sessionId,
  profileId,
  capabilities,
  workflow,
  onReview,
  onDraft,
}: Props & { workflow: Workflow; onReview: (source: Source) => void }) {
  const t = useUiText();
  const recipe = workflows[workflow];
  const [missing, setMissing] = useState<string[] | null>(null);
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const [packages, setPackages] = useState<SkillPackage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasRegistry = supportsMethod(capabilities, APPUI_SKILL_METHODS.SEARCH);

  useEffect(() => {
    let current = true;
    async function check() {
      const skills = await client.skillCommands(profileId, capabilities);
      const [installed, inventory] = await Promise.all([
        skills.list(),
        supportsMethod(capabilities, APPUI_INVENTORY_METHODS.TOOLS)
          ? client
              .inventoryCommands(sessionId, profileId, capabilities)
              .then((commands) => commands.tools())
          : null,
      ]);
      if (!current) return;
      const absent: string[] = [];
      const blocked: string[] = [];
      for (const [name, tool] of Object.entries(recipe.tools)) {
        const runtime = inventory?.tools.find((row) => row.name === tool);
        // Core can bundle or defer a tool outside the profile's installed directory.
        if (
          runtime
            ? runtime.status === "available"
            : inventory?.deferredModelTools?.includes(tool)
        )
          continue;
        const inProfile = installed.some((skill) => skill.name === name);
        if (runtime || (inventory && inProfile)) blocked.push(tool);
        else if (!inProfile) absent.push(name);
      }
      setUnavailable(blocked);
      setMissing(absent);
      if (absent.length && hasRegistry) {
        // A multi-skill package can have a different name from the skill it supplies.
        const result = await skills.search("");
        if (current) setPackages(result.packages);
      }
    }
    void check().catch((reason) => {
      if (current) setError(skillErrorText(reason));
    });
    return () => {
      current = false;
    };
  }, [client, sessionId, profileId, capabilities, recipe, hasRegistry]);

  return (
    <section
      aria-label={t("Required skills")}
      className={styles.workflowStatus}
    >
      <p>{t(recipe.prompt)}</p>
      {error && (
        <p role="alert">
          {t("The skill check failed.")} {error}
        </p>
      )}
      {missing === null && !error && (
        <p role="status">{t("Loading skills…")}</p>
      )}
      {unavailable.map((tool) => (
        <p key={tool}>
          {t("{tool} is unavailable in this session.", { tool })}
        </p>
      ))}
      {missing?.map((name) => {
        const sources = packages?.filter(
          (item) =>
            item.sourceCommit &&
            item.reviewedAt &&
            Number.isFinite(Date.parse(item.reviewedAt)) &&
            (item.skills.includes(name) ||
              (!item.skills.length && item.name === name)),
        );
        return (
          <div key={name}>
            <p>{t("This workflow needs the {name} skill.", { name })}</p>
            {!hasRegistry ? (
              <p>{t("This server does not offer a skill registry.")}</p>
            ) : packages === null && !error ? (
              <p role="status">{t("Loading registry…")}</p>
            ) : (
              sources?.length === 0 && (
                <p>{t("No reviewed package supplies this skill.")}</p>
              )
            )}
            {sources?.map((item) => (
              <button
                type="button"
                key={item.name}
                onClick={() =>
                  onReview({
                    kind: "skill",
                    name: item.name,
                    repo: item.repo,
                    commit: item.sourceCommit!,
                  })
                }
              >
                {t("Review the source of {name}", { name: item.name })}
              </button>
            ))}
          </div>
        );
      })}
      {missing?.length === 0 && !unavailable.length && (
        <button type="button" onClick={() => onDraft(t(recipe.prompt))}>
          {t("Add to draft")}
        </button>
      )}
    </section>
  );
}
