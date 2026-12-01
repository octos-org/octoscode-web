import { useEffect, useState } from "react";
import type {
  OctosUiClient,
  UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import { skillErrorText } from "./install-review.ts";
import type { InstalledSkill } from "@octos-org/octoscode-client/skills";
import { useUiText } from "../preferences/ui-text.tsx";
import catalog from "./mofa-site-presets.json";
import styles from "./SkillsDialog.module.css";

// The catalog is the projection of this skill revision's studio /api/meta.
// Core reports the SKILL.md version. A reviewed install also identifies the
// commit; older installs identify their upstream through .source instead.
export function SitePresetPicker({
  client,
  profileId,
  capabilities,
  onDraft,
}: {
  client: OctosUiClient;
  profileId: string;
  capabilities: UiProtocolCapabilities;
  onDraft: (text: string) => void;
}) {
  const t = useUiText();
  const [index, setIndex] = useState(0);
  const [installed, setInstalled] = useState<InstalledSkill | null>();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    setInstalled(undefined);
    setError(null);
    client
      .skillCommands(profileId, capabilities)
      .then((commands) => commands.list())
      .then(
        (skills) => {
          if (current)
            setInstalled(
              skills.find((skill) => skill.name === catalog.skill) ?? null,
            );
        },
        (reason) => {
          if (current) setError(skillErrorText(reason));
        },
      );
    return () => {
      current = false;
    };
  }, [client, profileId, capabilities]);
  if (error !== null)
    return (
      <p role="alert">
        {t("The skill check failed.")} {error}
      </p>
    );
  if (installed === undefined)
    return <p role="status">{t("Loading skills…")}</p>;
  const source = installed?.sourceRepo
    ?.toLowerCase()
    .replace(
      /^(?:(?:https?|git):\/\/github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)/,
      "",
    )
    .replace(/\.git$/, "");
  const matches =
    installed?.version === catalog.version &&
    (installed.sourceCommit
      ? installed.sourceCommit === catalog.sourceCommit
      : source === catalog.sourceRepo);
  if (!matches)
    return (
      <p role="status">
        {t("Website presets are unavailable for this installed skill version.")}
      </p>
    );

  const preset = catalog.presets[index]!;
  const pages = preset.pages.map((page) => `${page.title} (${page.slug})`);
  return (
    <section
      className={styles.workflowStatus}
      aria-label={t("Website presets")}
    >
      <label>
        {t("Website preset")}{" "}
        <select
          value={preset.id}
          onChange={(event) => setIndex(event.currentTarget.selectedIndex)}
        >
          {catalog.presets.map((item) => (
            <option key={item.id} value={item.id}>
              {t(item.label)} · {item.id}
            </option>
          ))}
        </select>
      </label>
      <p>{t("Template: {template}", { template: preset.template })}</p>
      <ol aria-label={t("Site pages")}>
        {preset.pages.map((page) => (
          <li key={page.slug}>
            {page.title} · <code>{page.slug}</code>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={() =>
          onDraft(
            t(
              "Build a website using the {preset} preset from mofa-site, the {template} template, and these pages: {pages}.",
              {
                preset: preset.id,
                template: preset.template,
                pages: pages.join(", "),
              },
            ),
          )
        }
      >
        {t("Add to draft")}
      </button>
    </section>
  );
}
