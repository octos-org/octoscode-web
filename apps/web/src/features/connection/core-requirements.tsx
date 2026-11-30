import { useEffect, useState, type ReactNode } from "react";
import type { OctosUiClient } from "@octos-org/octoscode-client";
import {
  CORE_UI_METHODS,
  supportsMethod,
  type UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";

/** Core's guide for replacing an older server with the current release. */
export const CORE_UPGRADE_GUIDE_URL =
  "https://github.com/octos-org/octos/blob/main/docs/UPGRADE-v2.1.0.md";

/**
 * The first Octos release that offers each entry's methods (N71), read from
 * the advertised method lists of the release tags; 2.0.3 offers none of them.
 * - 2.0.4-rc.1 (and every later release): `cron/create` / `cron/delete`,
 *   `mcp/connector/*` and `mcp/oauth/*`, `memory.session_scope.v1`,
 *   `session/execution_environment/read`.
 * - 2.1.0: `memory/entries` / `edit` / `delete`,
 *   `profile/skills/install_reviewed`, and the `session/files.list` tree.
 */
export const CORE_RELEASES = {
  scheduledTaskWrites: "2.0.4-rc.1",
  connectorManagement: "2.0.4-rc.1",
  sessionMemory: "2.0.4-rc.1",
  executionEnvironment: "2.0.4-rc.1",
  memoryEditing: "2.1.0",
  reviewedSkillInstall: "2.1.0",
  workspaceTree: "2.1.0",
} as const;

export interface CoreUpgrade {
  /** The first release that offers the feature. */
  since: string;
  /** The connected Core's version: undefined until known, null when unreported. */
  server: string | null | undefined;
}

/**
 * An unavailable feature is an upgrade only while the server is older than
 * its first release (or does not say which it is); a newer server that still
 * leaves it out has another reason, which the caller states instead.
 */
export function coreUpgrade(
  available: boolean,
  since: string,
  server: string | null | undefined,
): CoreUpgrade | null {
  if (available) return null;
  if (server && compareVersions(server, since) >= 0) return null;
  return { since, server };
}

/** Reads the Core's version once per connection, only where it is offered. */
export function useServerVersion(
  client: OctosUiClient | null,
  capabilities: UiProtocolCapabilities | undefined,
  authorityKey: string,
): string | null | undefined {
  const offered = supportsMethod(
    capabilities,
    CORE_UI_METHODS.SYSTEM_STATUS_GET,
  );
  const [read, setRead] = useState<{
    key: string;
    version: string | null;
  } | null>(null);
  useEffect(() => {
    if (!client || !offered) return;
    let current = true;
    client.readServerVersion().then(
      (version) => current && setRead({ key: authorityKey, version }),
      () => current && setRead({ key: authorityKey, version: null }),
    );
    return () => {
      current = false;
    };
  }, [client, offered, authorityKey]);
  if (!client || !capabilities) return undefined;
  if (!offered) return null;
  return read?.key === authorityKey ? read.version : undefined;
}

/** `{feature} needs Octos x or newer`, the server's version, and the guide. */
export function CoreUpgradeNotice({
  upgrade,
  className,
  children,
}: {
  upgrade: CoreUpgrade;
  className?: string | undefined;
  children: ReactNode;
}) {
  const t = useUiText();
  return (
    <p className={className} data-core-upgrade={upgrade.since}>
      {children}{" "}
      {upgrade.server
        ? t("This server runs Octos {version}.", { version: upgrade.server })
        : upgrade.server === null
          ? t("This server did not report its version.")
          : null}{" "}
      <a
        href={CORE_UPGRADE_GUIDE_URL}
        target="_blank"
        rel="noreferrer noopener"
      >
        {t("How to update Octos")}
      </a>
    </p>
  );
}

/** Numeric x.y.z, then a pre-release below its release (2.1.0-rc.1 < 2.1.0). */
export function compareVersions(left: string, right: string): number {
  const parse = (value: string) => {
    const [core = "", pre = ""] = value
      .trim()
      .replace(/^v/, "")
      .split(/[+]/)[0]!
      .split(/-(.*)/);
    return { parts: core.split(".").map((part) => Number(part) || 0), pre };
  };
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < 3; index += 1) {
    const delta = (a.parts[index] ?? 0) - (b.parts[index] ?? 0);
    if (delta) return Math.sign(delta);
  }
  if (a.pre === b.pre) return 0;
  if (!a.pre) return 1;
  if (!b.pre) return -1;
  return a.pre.localeCompare(b.pre, "en", { numeric: true });
}
