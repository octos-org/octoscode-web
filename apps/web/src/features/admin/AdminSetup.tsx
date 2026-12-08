import { useState } from "react";
import type {
  AdminAccess,
  AdminCommands,
  DeploymentMode,
  SmtpSettings,
} from "@octos-org/octoscode-client/admin";
import { SetupProfiles } from "./SetupProfiles.tsx";
import { ErrorNotice } from "../error/ErrorNotice.tsx";
import { usePreferences } from "../preferences/preferences.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { adminNext, useAdminRead, type Read } from "./admin-access.ts";
import styles from "./Admin.module.css";

/**
 * First-time setup and sign-in, from the former /admin/ setup pages: replace
 * the bootstrap admin token, let people sign in with an emailed code, pick
 * the deployment mode, and record that setup is done.
 */
export function AdminSetup({
  commands,
  access,
  onContinue,
  onTokenReplaced,
  tokenReplaced,
  migratedBookmark,
}: {
  commands: AdminCommands;
  access: AdminAccess;
  onContinue: () => void;
  /** This browser connected with the token that was just replaced. */
  onTokenReplaced: (token: string) => void;
  /** This tab already replaced its token (and reconnected, remounting this). */
  tokenReplaced: boolean;
  migratedBookmark: boolean;
}) {
  const t = useUiText();
  const { language } = usePreferences();
  const locale = language === "zh" ? "zh-CN" : "en-US";
  const [rotated, reloadRotated] = useAdminRead((signal) =>
    commands.tokenRotated(signal),
  );
  const [signIn, reloadSignIn] = useAdminRead((signal) =>
    commands.signIn(signal),
  );
  const [smtp, reloadSmtp] = useAdminRead((signal) => commands.smtp(signal));
  const [mode, reloadMode] = useAdminRead((signal) =>
    commands.deploymentMode(signal),
  );
  const [setup, reloadSetup] = useAdminRead((signal) =>
    commands.setupState(signal),
  );
  const failed = (read: Read<unknown>, title: string, retry: () => void) =>
    read.status === "failed" ? (
      <ErrorNotice
        title={title}
        next={adminNext(read.error, t)}
        error={read.error}
        onRetry={retry}
      />
    ) : read.status === "loading" ? (
      <p className={styles.muted}>{t("Loading…")}</p>
    ) : null;
  return (
    <div className={styles.page}>
      {migratedBookmark ? (
        <p className={styles.note} role="status">
          {t(
            "This old administration page has moved. Use Server setup or choose a section under Administration.",
          )}
        </p>
      ) : null}
      <section data-settings-group="">
        <h2 data-setting="admin-token">{t("Admin token")}</h2>
        {failed(
          rotated,
          t("Couldn’t read the admin token status"),
          reloadRotated,
        )}
        {rotated.status === "ready" ? (
          <TokenRotation
            commands={commands}
            rotated={rotated.value}
            connectedWithToken={access.adminToken || tokenReplaced}
            replacedHere={tokenReplaced}
            onReplaced={(token) => {
              reloadRotated();
              reloadSetup();
              if (access.adminToken) onTokenReplaced(token);
            }}
          />
        ) : null}
      </section>
      <section data-settings-group="">
        <h2 data-setting="email-sign-in">{t("Email sign-in")}</h2>
        {failed(signIn, t("Couldn’t read how people sign in"), reloadSignIn)}
        {signIn.status === "ready" ? (
          <ul className={styles.facts}>
            <li data-on={signIn.value.emailLogin}>
              {signIn.value.emailLogin
                ? t(
                    "People you invite can sign in with a code sent to their email.",
                  )
                : t(
                    "Email sign-in is off. It needs a mail server below and at least one invited person.",
                  )}
            </li>
            <li data-on={signIn.value.adminTokenLogin}>
              {signIn.value.adminTokenLogin
                ? t("The admin token signs in as the server's administrator.")
                : t("This server has no admin token sign-in.")}
            </li>
          </ul>
        ) : null}
        {failed(smtp, t("Couldn’t read the mail server settings"), reloadSmtp)}
        {smtp.status === "ready" ? (
          <SmtpForm
            commands={commands}
            settings={smtp.value}
            onSaved={() => {
              reloadSmtp();
              reloadSignIn();
            }}
          />
        ) : null}
      </section>
      <section data-settings-group="" data-setting="deployment">
        <h2>{t("Deployment")}</h2>
        {failed(mode, t("Couldn’t read the deployment mode"), reloadMode)}
        {mode.status === "ready" ? (
          <DeploymentForm
            commands={commands}
            mode={mode.value.mode}
            detected={mode.value.detected}
            onSaved={reloadMode}
          />
        ) : null}
      </section>
      <section data-settings-group="" data-setting="setup-state">
        <h2>{t("Setup")}</h2>
        {failed(setup, t("Couldn’t read the setup state"), reloadSetup)}
        {setup.status === "ready" ? (
          <SetupDone
            commands={commands}
            completedAt={setup.value.completedAt}
            skipped={setup.value.skipped}
            locale={locale}
            onDone={reloadSetup}
          />
        ) : null}
        {setup.status === "ready" && setup.value.completedAt ? (
          <SetupProfiles commands={commands} onContinue={onContinue} />
        ) : null}
      </section>
    </div>
  );
}

function TokenRotation({
  commands,
  rotated,
  connectedWithToken,
  replacedHere,
  onReplaced,
}: {
  commands: AdminCommands;
  rotated: boolean;
  connectedWithToken: boolean;
  replacedHere: boolean;
  onReplaced: (token: string) => void;
}) {
  const t = useUiText();
  const [value, setValue] = useState("");
  const [confirm, setConfirm] = useState("");
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState(false);
  if (rotated)
    return (
      <p className={styles.note} role="status">
        {done || replacedHere
          ? connectedWithToken
            ? t(
                "Admin token replaced. This browser now connects with the new one; keep it somewhere safe.",
              )
            : t("Admin token replaced. Keep it somewhere safe.")
          : t(
              "This server uses an admin token you chose. To choose another one, run “octos admin reset-token” on the server, then set it here.",
            )}
      </p>
    );
  const problem =
    value && value.trim() !== value
      ? t("Remove the spaces at the start or end.")
      : value && value.length < 8
        ? t("Use at least 8 characters ({count} now).", {
            count: value.length,
          })
        : confirm && confirm !== value
          ? t("The two entries are different.")
          : null;
  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        if (problem || !value || confirm !== value) return;
        setBusy(true);
        setError(null);
        commands.rotateToken(value).then(
          () => {
            setDone(true);
            setBusy(false);
            onReplaced(value);
          },
          (reason: unknown) => {
            setError(reason);
            setBusy(false);
          },
        );
      }}
    >
      <p className={styles.note}>
        {t(
          "This server still accepts the token it started with. Replace it with one you choose; the old one stops working at once.",
        )}
      </p>
      <label>
        {t("New admin token")}
        <input
          type={shown ? "text" : "password"}
          autoComplete="new-password"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      <label>
        {t("Type it again")}
        <input
          type={shown ? "text" : "password"}
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
        />
      </label>
      <label className={styles.inline}>
        <input
          type="checkbox"
          checked={shown}
          onChange={(event) => setShown(event.target.checked)}
        />
        {t("Show what I type")}
      </label>
      {problem ? <p className={styles.warning}>{problem}</p> : null}
      {error ? (
        <ErrorNotice
          title={t("The admin token was not replaced")}
          next={adminNext(error, t)}
          error={error}
        />
      ) : null}
      <div className={styles.actions}>
        <button
          type="submit"
          disabled={busy || Boolean(problem) || !value || confirm !== value}
        >
          {busy ? t("Replacing…") : t("Replace admin token")}
        </button>
      </div>
    </form>
  );
}

function SmtpForm({
  commands,
  settings,
  onSaved,
}: {
  commands: AdminCommands;
  settings: SmtpSettings;
  onSaved: () => void;
}) {
  const t = useUiText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const [testTo, setTestTo] = useState("");
  const [test, setTest] = useState<
    | { status: "sending" }
    | { status: "sent" | "refused"; detail: string }
    | { status: "failed"; error: unknown }
    | null
  >(null);
  return (
    <>
      <form
        className={styles.form}
        onChange={() => setSaved(false)}
        onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          const field = (name: string) => String(fields.get(name) ?? "").trim();
          const password = String(fields.get("password") ?? "");
          setBusy(true);
          setError(null);
          commands
            .saveSmtp({
              host: field("host"),
              port: Number(field("port")),
              username: field("username"),
              fromAddress: field("from"),
              ...(password ? { password } : {}),
              selfRegistration: fields.get("self") === "on",
            })
            .then(
              () => {
                setSaved(true);
                setBusy(false);
                onSaved();
              },
              (reason: unknown) => {
                setError(reason);
                setBusy(false);
              },
            );
        }}
      >
        <p className={styles.note}>
          {t(
            "Sign-in codes are sent through this mail server. Codes expire after 5 minutes.",
          )}
        </p>
        <div className={styles.fieldRow}>
          <label className={styles.grow}>
            {t("Mail server (SMTP host)")}
            <input name="host" defaultValue={settings.host} required />
          </label>
          <label>
            {t("Port")}
            <input
              name="port"
              type="number"
              min="1"
              max="65535"
              defaultValue={settings.port}
              required
            />
          </label>
        </div>
        <label>
          {t("User name")}
          <input
            name="username"
            autoComplete="off"
            defaultValue={settings.username}
          />
        </label>
        <label>
          {t("Password")}
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder={
              settings.passwordConfigured
                ? t("Saved; leave empty to keep it")
                : ""
            }
          />
        </label>
        <label>
          {t("Send codes from")}
          <input
            name="from"
            type="email"
            defaultValue={settings.fromAddress}
            placeholder={t("e.g. octos@example.com")}
            required
          />
        </label>
        <label className={styles.inline}>
          <input
            name="self"
            type="checkbox"
            defaultChecked={settings.selfRegistration}
          />
          {t("Anyone with an email address may create an account")}
        </label>
        {error ? (
          <ErrorNotice
            title={t("The mail server settings were not saved")}
            next={adminNext(error, t)}
            error={error}
          />
        ) : null}
        <div className={styles.actions}>
          <button type="submit" disabled={busy}>
            {busy ? t("Saving…") : t("Save mail server")}
          </button>
          <span role="status">{saved ? t("Saved.") : ""}</span>
        </div>
      </form>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          setTest({ status: "sending" });
          commands.testSmtp(testTo.trim()).then(
            ({ ok, detail }) =>
              setTest({ status: ok ? "sent" : "refused", detail }),
            (reason: unknown) => setTest({ status: "failed", error: reason }),
          );
        }}
      >
        <div className={styles.fieldRow}>
          <label className={styles.grow}>
            {t("Send a test email to")}
            <input
              type="email"
              value={testTo}
              required
              onChange={(event) => setTestTo(event.target.value)}
            />
          </label>
          <div className={styles.actions}>
            <button
              type="submit"
              disabled={!settings.host || test?.status === "sending"}
            >
              {test?.status === "sending" ? t("Sending…") : t("Send test")}
            </button>
          </div>
        </div>
        {test?.status === "sent" ? (
          <p role="status" className={styles.good}>
            {t("Sent. Check that inbox.")}
          </p>
        ) : test?.status === "refused" ? (
          <ErrorNotice
            title={t("The mail server did not take the test email")}
            next={
              test.detail ||
              t("Check the host, port, user name and password, then try again.")
            }
          />
        ) : test?.status === "failed" ? (
          <ErrorNotice
            title={t("The test email was not sent")}
            next={adminNext(test.error, t)}
            error={test.error}
          />
        ) : null}
      </form>
    </>
  );
}

const MODES: readonly DeploymentMode[] = ["local", "tenant", "cloud"];

function DeploymentForm({
  commands,
  mode,
  detected,
  onSaved,
}: {
  commands: AdminCommands;
  mode: DeploymentMode;
  detected: DeploymentMode | null;
  onSaved: () => void;
}) {
  const t = useUiText();
  const [choice, setChoice] = useState(mode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const label = {
    local: t("Local: on this computer or one private server"),
    tenant: t("Tenant: reached through an Octos tunnel"),
    cloud: t("Cloud: a public server that relays for others"),
  };
  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        commands.saveDeploymentMode(choice).then(
          () => {
            setBusy(false);
            onSaved();
          },
          (reason: unknown) => {
            setError(reason);
            setBusy(false);
          },
        );
      }}
    >
      <fieldset className={styles.choices}>
        <legend>{t("How this server is reached")}</legend>
        {MODES.map((option) => (
          <label key={option} className={styles.inline}>
            <input
              type="radio"
              name="mode"
              checked={choice === option}
              onChange={() => setChoice(option)}
            />
            {label[option]}
            {detected === option ? (
              <span className={styles.badge}>{t("Detected")}</span>
            ) : null}
          </label>
        ))}
      </fieldset>
      {detected && detected !== choice ? (
        <p className={styles.warning}>
          {t("This host looks like “{mode}”. Check before saving.", {
            mode: label[detected],
          })}
        </p>
      ) : null}
      {error ? (
        <ErrorNotice
          title={t("The deployment mode was not saved")}
          next={adminNext(error, t)}
          error={error}
        />
      ) : null}
      <div className={styles.actions}>
        <button type="submit" disabled={busy || choice === mode}>
          {busy ? t("Saving…") : t("Save deployment mode")}
        </button>
      </div>
    </form>
  );
}

function SetupDone({
  commands,
  completedAt,
  skipped,
  locale,
  onDone,
}: {
  commands: AdminCommands;
  completedAt: string | null;
  skipped: boolean;
  locale: string;
  onDone: () => void;
}) {
  const t = useUiText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const finished = completedAt ? new Date(completedAt) : null;
  return (
    <div className={styles.form}>
      <p className={styles.note} role="status">
        {finished && !Number.isNaN(finished.getTime())
          ? t("Setup was marked done on {date}.", {
              date: finished.toLocaleString(locale, {
                dateStyle: "medium",
                timeStyle: "short",
              }),
            })
          : skipped
            ? t("Setup was skipped. Everything above can still be changed.")
            : t(
                "Setup is not marked done yet. Connect a model in Models, then mark it done here.",
              )}
      </p>
      {error ? (
        <ErrorNotice
          title={t("Setup was not marked done")}
          next={adminNext(error, t)}
          error={error}
        />
      ) : null}
      {finished ? null : (
        <div className={styles.actions}>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setError(null);
              commands.finishSetup().then(
                () => {
                  setBusy(false);
                  onDone();
                },
                (reason: unknown) => {
                  setError(reason);
                  setBusy(false);
                },
              );
            }}
          >
            {t("Mark setup done")}
          </button>
        </div>
      )}
    </div>
  );
}
