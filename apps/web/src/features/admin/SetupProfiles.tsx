import { useState } from "react";
import {
  AdminRequestError,
  type AdminCommands,
} from "@octos-org/octoscode-client/admin";
import { ErrorNotice } from "../error/ErrorNotice.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { adminNext, useAdminRead } from "./admin-access.ts";
import styles from "./Admin.module.css";

const PAGE = 20;

export function SetupProfiles({
  commands,
  onContinue,
}: {
  commands: AdminCommands;
  onContinue: () => void;
}) {
  const t = useUiText();
  const [editing, setEditing] = useState(false);
  const [created, setCreated] = useState("");
  const [offset, setOffset] = useState(0);
  const [profiles, reload] = useAdminRead(
    async (signal) => ({
      offset,
      rows: await commands.profiles(offset, PAGE + 1, signal),
    }),
    String(offset),
  );
  return (
    <div className={styles.form}>
      {created ? (
        <p role="status" className={styles.good}>
          {t("Created profile {id}.", { id: created })}
        </p>
      ) : null}
      {editing ? (
        <CreateProfile
          commands={commands}
          onCancel={() => setEditing(false)}
          onCreated={(id) => {
            setCreated(id);
            setEditing(false);
            setOffset(0);
            reload();
          }}
        />
      ) : (
        <>
          <p className={styles.note}>
            {t(
              "Keep using your admin profile, or create a separate profile for a person or bot.",
            )}
          </p>
          <div className={styles.actions}>
            <button type="button" onClick={onContinue}>
              {t("Continue with admin profile")}
            </button>
            {profiles.status === "ready" ? (
              <button
                type="button"
                onClick={() => {
                  setCreated("");
                  setEditing(true);
                }}
              >
                {t("Create a separate profile")}
              </button>
            ) : null}
          </div>
        </>
      )}
      {profiles.status === "failed" ? (
        <ErrorNotice
          title={t("Couldn’t load profiles")}
          next={adminNext(profiles.error, t)}
          error={profiles.error}
          onRetry={reload}
        />
      ) : profiles.status === "ready" ? (
        <details>
          <summary>{t("Existing profiles")}</summary>
          {profiles.value.rows.length === 0 ? (
            <p className={styles.note}>{t("No profiles found.")}</p>
          ) : (
            <ul className={styles.rows}>
              {profiles.value.rows.slice(0, PAGE).map((profile) => (
                <li key={profile.id} className={styles.row}>
                  <span>{profile.name}</span>
                  <code>{profile.id}</code>
                </li>
              ))}
            </ul>
          )}
          {offset > 0 || profiles.value.rows.length > PAGE ? (
            <div className={styles.actions}>
              <button
                type="button"
                disabled={offset !== profiles.value.offset || offset === 0}
                onClick={() => setOffset(offset - PAGE)}
              >
                {t("Previous page")}
              </button>
              <button
                type="button"
                disabled={
                  offset !== profiles.value.offset ||
                  profiles.value.rows.length <= PAGE
                }
                onClick={() => setOffset(offset + PAGE)}
              >
                {t("Next page")}
              </button>
            </div>
          ) : null}
        </details>
      ) : (
        <p className={styles.muted}>{t("Loading…")}</p>
      )}
    </div>
  );
}

function CreateProfile({
  commands,
  onCancel,
  onCreated,
}: {
  commands: AdminCommands;
  onCancel: () => void;
  onCreated: (id: string) => void;
}) {
  const t = useUiText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  return (
    <form
      className={styles.form}
      onSubmit={async (event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const id = String(fields.get("id")).trim();
        const name = String(fields.get("name")).trim();
        if (!name || busy) return;
        setBusy(true);
        setError(null);
        try {
          const profile = await commands.createProfile(id, name);
          onCreated(profile.id);
        } catch (reason) {
          setError(reason);
          setBusy(false);
        }
      }}
    >
      <fieldset className={styles.choices} disabled={busy}>
        <legend>{t("Create a separate profile")}</legend>
        <label>
          {t("Profile ID")}
          <input
            name="id"
            required
            maxLength={64}
            pattern="[a-z0-9]([a-z0-9\-]*[a-z0-9])?"
            aria-describedby="admin-profile-id-hint"
            autoCapitalize="none"
            spellCheck={false}
          />
        </label>
        <p className={styles.note} id="admin-profile-id-hint">
          {t(
            "Use lowercase letters, digits or hyphens. Start and end with a letter or digit.",
          )}
        </p>
        <label>
          {t("Profile name")}
          <input name="name" required pattern={".*\\S.*"} />
        </label>
        {error ? (
          <ErrorNotice
            title={t("Profile creation failed")}
            next={
              error instanceof AdminRequestError && error.kind === "conflict"
                ? t("That profile ID already exists. Choose another ID.")
                : adminNext(error, t)
            }
            error={error}
          />
        ) : null}
        <div className={styles.actions}>
          <button type="submit">
            {busy ? t("Creating…") : t("Create profile")}
          </button>
          <button type="button" onClick={onCancel}>
            {t("Cancel")}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
