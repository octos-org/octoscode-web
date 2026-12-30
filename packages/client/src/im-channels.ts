import { httpUrl, serverApiUrl, serverFetch } from "./server-url.ts";

export type ImProvider = "feishu" | "wecom" | "slack" | "telegram";

export type ImPermissionProfile = "read_only" | "sandbox" | "full";

export interface ImCredentialsInput {
  app_id?: string;
  app_secret?: string;
  bot_token?: string;
  signing_secret?: string;
  verification_token?: string;
  encrypt_key?: string;
  agent_id?: string;
  api_base_url?: string;
}

export interface ImCredentialsSummary {
  app_id?: string;
  agent_id?: string;
  api_base_url?: string;
  has_app_secret: boolean;
  has_bot_token: boolean;
  has_signing_secret: boolean;
  has_verification_token: boolean;
  has_encrypt_key: boolean;
}

export interface ImChannelStats {
  messages_received: number;
  replies_sent: number;
  last_event_at?: number | null;
  last_error?: string | null;
  polling_active: boolean;
}

export interface ImChannelView {
  id: string;
  owner_user_id: string;
  profile_id: string;
  provider: ImProvider;
  name: string;
  enabled: boolean;
  workspace_root: string;
  permission_profile: ImPermissionProfile;
  require_mention_in_groups: boolean;
  polling_enabled: boolean;
  allowed_senders: string[];
  credentials: ImCredentialsSummary;
  webhook_path: string;
  stats: ImChannelStats;
  created_at: number;
  updated_at: number;
}

export interface CreateImChannelInput {
  provider: ImProvider;
  name: string;
  enabled?: boolean;
  workspace_root?: string;
  permission_profile?: ImPermissionProfile;
  require_mention_in_groups?: boolean;
  polling_enabled?: boolean;
  allowed_senders?: string[];
  credentials?: ImCredentialsInput;
}

export interface UpdateImChannelInput {
  name?: string;
  enabled?: boolean;
  workspace_root?: string;
  permission_profile?: ImPermissionProfile;
  require_mention_in_groups?: boolean;
  polling_enabled?: boolean;
  allowed_senders?: string[];
  credentials?: ImCredentialsInput;
  rotate_webhook_secret?: boolean;
}

export interface TestImChannelInput {
  message: string;
  chat_id?: string;
  sender_name?: string;
  send_outbound?: boolean;
}

export interface TestImChannelResult {
  session_id: string;
  turn_id: string;
  reply: string;
  delivered_outbound: boolean;
  outbound_error?: string;
}

export interface ImChannelCommands {
  list: (signal?: AbortSignal) => Promise<ImChannelView[]>;
  create: (
    input: CreateImChannelInput,
    signal?: AbortSignal,
  ) => Promise<ImChannelView>;
  update: (
    id: string,
    input: UpdateImChannelInput,
    signal?: AbortSignal,
  ) => Promise<ImChannelView>;
  remove: (id: string, signal?: AbortSignal) => Promise<void>;
  test: (
    id: string,
    input: TestImChannelInput,
    signal?: AbortSignal,
  ) => Promise<TestImChannelResult>;
  resolveWebhookUrl: (webhookPath: string) => string;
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
  return `IM channel request failed with HTTP ${response.status}`;
}

export function createImChannelCommands(options: {
  endpoint: string;
  token?: string;
  fetch?: typeof fetch;
}): ImChannelCommands {
  const api = (route: string) => serverApiUrl(options.endpoint, route);

  async function requestJson<T>(route: string, init: RequestInit): Promise<T> {
    const response = await serverFetch(options, api(route), init);
    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }
    return (await response.json()) as T;
  }

  return {
    async list(signal) {
      const data = await requestJson<{ channels?: ImChannelView[] }>(
        "im/channels",
        {
          method: "GET",
          ...(signal ? { signal } : {}),
        },
      );
      return Array.isArray(data.channels) ? data.channels : [];
    },

    async create(input, signal) {
      const data = await requestJson<{ channel?: ImChannelView }>(
        "im/channels",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
          ...(signal ? { signal } : {}),
        },
      );
      if (!data.channel) {
        throw new Error("Server did not return the created IM channel");
      }
      return data.channel;
    },

    async update(id, input, signal) {
      const data = await requestJson<{ channel?: ImChannelView }>(
        `im/channels/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
          ...(signal ? { signal } : {}),
        },
      );
      if (!data.channel) {
        throw new Error("Server did not return the updated IM channel");
      }
      return data.channel;
    },

    async remove(id, signal) {
      await requestJson<{ ok?: boolean }>(
        `im/channels/${encodeURIComponent(id)}`,
        {
          method: "DELETE",
          ...(signal ? { signal } : {}),
        },
      );
    },

    async test(id, input, signal) {
      const data = await requestJson<{ result?: TestImChannelResult }>(
        `im/channels/${encodeURIComponent(id)}/test`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
          ...(signal ? { signal } : {}),
        },
      );
      if (!data.result) {
        throw new Error("Server did not return an IM test turn result");
      }
      return data.result;
    },

    resolveWebhookUrl(webhookPath) {
      try {
        const base = httpUrl(options.endpoint);
        const prefix = base.pathname.replace(
          /^\/$|\/api\/ui-protocol\/ws$/,
          "",
        );
        const normalized = webhookPath.startsWith("/")
          ? webhookPath
          : `/${webhookPath}`;
        return `${base.origin}${prefix}${normalized}`;
      } catch {
        return webhookPath;
      }
    },
  };
}
