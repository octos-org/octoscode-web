import { useLayoutEffect, useRef, useState } from "react";
import type { OctosUiClient } from "@octos-org/octoscode-client/protocol";
import type { LocalModelInventory } from "@octos-org/octoscode-client/onboarding";
import { modelCapabilityLabels } from "../composer-bar/model-facts.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  localServiceName,
  type LocalModelChoice,
} from "./local-model-route.ts";
import styles from "./LocalModelPicker.module.css";

export type LocalModelClient = Pick<OctosUiClient, "listLocalModels">;

export function LocalModelPicker({
  client,
  disabled,
  selectedModel,
  onSelect,
  onSave,
}: {
  client: LocalModelClient;
  disabled: boolean;
  selectedModel?: LocalModelChoice | null;
  onSelect?(choice: LocalModelChoice | null): void;
  onSave?(choice: LocalModelChoice): Promise<void>;
}) {
  const t = useUiText();
  const [rows, setRows] = useState<LocalModelInventory[] | null>(null);
  const [draftKey, setSelected] = useState("");
  const selected = onSelect
    ? selectedModel
      ? JSON.stringify([selectedModel.service, selectedModel.id])
      : ""
    : draftKey;
  const [phase, setPhase] = useState<"idle" | "finding" | "saving">("idle");
  const [notice, setNotice] = useState("");
  const generation = useRef(0);
  const active = useRef(false);
  useLayoutEffect(() => {
    setRows(null);
    setSelected("");
    setNotice("");
    setPhase("idle");
    active.current = false;
    return () => {
      generation.current++;
    };
  }, [client]);

  async function find() {
    if (disabled || active.current) return;
    active.current = true;
    const request = generation.current;
    setPhase("finding");
    onSelect?.(null);
    setRows(null);
    setSelected("");
    setNotice("");
    try {
      const result = await client.listLocalModels();
      if (request === generation.current) setRows(result);
    } catch {
      if (request === generation.current)
        setNotice("Could not check local models. Try again.");
    } finally {
      if (request === generation.current) {
        active.current = false;
        setPhase("idle");
      }
    }
  }
  const choices =
    rows?.flatMap((row) =>
      row.models.map((model) => ({ service: row.service, model })),
    ) ?? [];
  const choice = choices.find(
    (item) => JSON.stringify([item.service, item.model.id]) === selected,
  );
  async function choose() {
    if (!choice || !onSave || disabled || active.current) return;
    active.current = true;
    const request = generation.current;
    setPhase("saving");
    setNotice("");
    try {
      await onSave({ service: choice.service, id: choice.model.id });
      if (request === generation.current)
        setNotice("Model configuration saved.");
    } catch (error) {
      if (request === generation.current)
        setNotice(
          error instanceof Error
            ? error.message
            : "The provider configuration was not saved.",
        );
    } finally {
      if (request === generation.current) {
        active.current = false;
        setPhase("idle");
      }
    }
  }
  const busy = disabled || phase !== "idle";
  return (
    <section className={styles.picker} aria-label={t("Local models")}>
      <button
        type="button"
        className="button button-ghost"
        disabled={busy}
        onClick={() => void find()}
      >
        {t(
          phase === "finding"
            ? "Checking local models…"
            : "Find models on the Octos computer",
        )}
      </button>
      {rows?.map((row) => {
        const service = localServiceName(row.service);
        const reason =
          row.status === "unreachable"
            ? "Install or start {service} on the computer running Octos, then check again."
            : row.status === "authentication_required"
              ? "{service} requires authentication. Use manual provider setup."
              : row.status === "invalid_response"
                ? "{service} returned an unreadable model list. Check its local server."
                : !row.models.length
                  ? "Download a chat model in {service}, then check again."
                  : null;
        return reason && <p key={row.service}>{t(reason, { service })}</p>;
      })}
      {choices.length > 0 && (
        <>
          <label>
            {t("Installed model")}
            <select
              value={selected}
              disabled={busy}
              onChange={(e) => {
                const key = e.target.value;
                setSelected(key);
                if (onSelect) {
                  const item = choices.find(
                    (candidate) =>
                      JSON.stringify([
                        candidate.service,
                        candidate.model.id,
                      ]) === key,
                  );
                  onSelect(
                    item ? { service: item.service, id: item.model.id } : null,
                  );
                }
                setNotice("");
              }}
            >
              <option value="">{t("Choose a model")}</option>
              {choices.map(({ service, model }) => {
                const key = JSON.stringify([service, model.id]);
                return (
                  <option key={key} value={key}>
                    {localServiceName(service)} · {model.id}
                  </option>
                );
              })}
            </select>
          </label>
          {choice && (
            <>
              <p>
                {modelCapabilityLabels(
                  {
                    vision: choice.model.vision ?? undefined,
                    tools: choice.model.tools ?? undefined,
                  },
                  t,
                ).join(" · ")}
              </p>
              {onSave && (
                <button
                  className="button button-primary"
                  type="button"
                  disabled={busy}
                  onClick={() => void choose()}
                >
                  {t(phase === "saving" ? "Working…" : "Test and save")}
                </button>
              )}
            </>
          )}
        </>
      )}
      {notice && <p role="status">{t(notice)}</p>}
    </section>
  );
}
