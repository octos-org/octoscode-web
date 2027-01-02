import { serverApiUrl, serverFetch } from "./server-url.ts";

export type ExtensionBinaryState = "installed" | "bundled" | "none";
export type ExtensionMcpState = "registered" | "disabled" | "none" | "n/a";
export type ExtensionSkillState = "installed" | "bundled" | "none" | "n/a";

export type ExtensionJobPhase =
  | "starting"
  | "fetching_fonts"
  | "building"
  | "registering_mcp"
  | "installing_skills"
  | "removing"
  | "succeeded"
  | "failed"
  | (string & {});

export interface ExtensionJobView {
  action: "install" | "remove" | (string & {});
  phase: ExtensionJobPhase;
  running: boolean;
  started_at: number;
  finished_at: number | null;
  error: string | null;
  log_tail: string[];
}

export interface ExtensionStatusView {
  name: string;
  package: string;
  binary: string;
  repo: string;
  rev: string;
  description: string;
  register_mcp: boolean;
  has_skill: boolean;
  skills: string[];
  binary_state: ExtensionBinaryState;
  mcp_state: ExtensionMcpState;
  skill_state: ExtensionSkillState;
  installed: boolean;
  job: ExtensionJobView | null;
}

export interface ExtensionsListResult {
  can_manage: boolean;
  extensions: ExtensionStatusView[];
}

export interface InstallExtensionOptions {
  rev?: string;
}

export interface ExtensionCommands {
  list: (signal?: AbortSignal) => Promise<ExtensionsListResult>;
  install: (
    name: string,
    options?: InstallExtensionOptions,
    signal?: AbortSignal,
  ) => Promise<ExtensionStatusView>;
  remove: (name: string, signal?: AbortSignal) => Promise<ExtensionStatusView>;
}

export class ExtensionApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ExtensionApiError";
    this.status = status;
  }
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: unknown };
    if (typeof data.error === "string" && data.error.trim()) {
      return data.error;
    }
  } catch {
    // ignore JSON parse failure
  }
  return `Extension request failed with HTTP ${response.status}`;
}

export function createExtensionCommands(options: {
  endpoint: string;
  token?: string;
  fetch?: typeof fetch;
}): ExtensionCommands {
  const api = (route: string) => serverApiUrl(options.endpoint, route);

  async function requestJson<T>(route: string, init: RequestInit): Promise<T> {
    const response = await serverFetch(options, api(route), init);
    if (!response.ok) {
      throw new ExtensionApiError(
        await readErrorMessage(response),
        response.status,
      );
    }
    return (await response.json()) as T;
  }

  return {
    async list(signal) {
      const data = await requestJson<{
        can_manage?: boolean;
        extensions?: ExtensionStatusView[];
      }>("extensions", {
        method: "GET",
        ...(signal ? { signal } : {}),
      });
      return {
        can_manage: Boolean(data.can_manage),
        extensions: Array.isArray(data.extensions) ? data.extensions : [],
      };
    },

    async install(name, installOptions, signal) {
      const payload = installOptions?.rev?.trim()
        ? { rev: installOptions.rev.trim() }
        : {};
      const data = await requestJson<{ extension?: ExtensionStatusView }>(
        `extensions/${encodeURIComponent(name)}/install`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          ...(signal ? { signal } : {}),
        },
      );
      if (!data.extension) {
        throw new ExtensionApiError(
          "Server did not return extension status",
          500,
        );
      }
      return data.extension;
    },

    async remove(name, signal) {
      const data = await requestJson<{ extension?: ExtensionStatusView }>(
        `extensions/${encodeURIComponent(name)}/remove`,
        {
          method: "POST",
          ...(signal ? { signal } : {}),
        },
      );
      if (!data.extension) {
        throw new ExtensionApiError(
          "Server did not return extension status",
          500,
        );
      }
      return data.extension;
    },
  };
}
