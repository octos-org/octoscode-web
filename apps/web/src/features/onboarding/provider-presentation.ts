import type { LlmCatalogResult } from "@octos-org/octoscode-client";

export type CatalogFamily = LlmCatalogResult["families"][number];

// `plan`: billed by a subscription, so no per-token price applies to its runs.
// N16/T-0776: each family names where its key comes from (official page,
// verified 2026-11-29), the default address the server already uses, and a
// <=3-step guide. Local servers are keyless by nature.
type KeySteps = "plan" | "console" | "account";
const PROVIDERS: readonly {
  aliases: readonly string[];
  name: string;
  tag: string;
  plan?: boolean;
  keyUrl?: string;
  keySteps?: KeySteps;
  defaultBaseUrl?: string;
  keyless?: true;
}[] = [
  {
    aliases: ["zai-coding"],
    keyUrl: "https://z.ai/model-api",
    keySteps: "plan",
    defaultBaseUrl: "https://api.z.ai/api/coding/paas/v4",
    name: "Z.ai Coding Plan",
    tag: "GLM coding and agents",
    plan: true,
  },
  {
    aliases: ["moonshot-coding", "kimi-coding"],
    keyUrl: "https://www.kimi.com/coding",
    keySteps: "plan",
    defaultBaseUrl: "https://api.kimi.com/coding/v1",
    name: "Kimi Coding Plan",
    tag: "Kimi models for coding",
    plan: true,
  },
  {
    aliases: ["deepseek"],
    keyUrl: "https://platform.deepseek.com/api_keys",
    keySteps: "console",
    defaultBaseUrl: "https://api.deepseek.com/v1",
    name: "DeepSeek 深度求索",
    tag: "Reasoning and coding",
  },
  {
    aliases: ["moonshot", "kimi"],
    keyUrl: "https://platform.moonshot.cn/console/api-keys",
    keySteps: "console",
    defaultBaseUrl: "https://api.moonshot.ai/v1",
    name: "Kimi 月之暗面",
    tag: "Long context and reasoning",
  },
  {
    aliases: ["zai"],
    keyUrl: "https://z.ai/model-api",
    keySteps: "console",
    defaultBaseUrl: "https://api.z.ai/api/paas/v4",
    name: "Z.ai",
    tag: "GLM coding and agents",
  },
  {
    aliases: ["dashscope", "qwen"],
    keyUrl: "https://bailian.console.aliyun.com/",
    keySteps: "console",
    defaultBaseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    name: "通义千问",
    tag: "Multimodal and coding",
  },
  {
    aliases: ["minimax"],
    keyUrl:
      "https://www.minimax.io/platform/user-center/basic-information/interface-key",
    keySteps: "console",
    defaultBaseUrl: "https://api.minimax.io/v1",
    name: "MiniMax",
    tag: "Fast and cost-efficient",
  },
  {
    aliases: ["zhipu"],
    keyUrl: "https://open.bigmodel.cn/usercenter/apikeys",
    keySteps: "console",
    defaultBaseUrl: "https://open.bigmodel.cn/api/paas/v4",
    name: "智谱 AI",
    tag: "GLM coding and agents",
  },
  {
    aliases: ["anthropic"],
    keyUrl: "https://console.anthropic.com/settings/keys",
    keySteps: "console",
    defaultBaseUrl: "https://api.anthropic.com",
    name: "Anthropic",
    tag: "Claude models from Anthropic",
  },
  {
    aliases: ["gemini"],
    keyUrl: "https://aistudio.google.com/app/apikey",
    keySteps: "console",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    name: "Google Gemini",
    tag: "Gemini models from Google",
  },
  {
    aliases: ["groq"],
    keyUrl: "https://console.groq.com/keys",
    keySteps: "console",
    defaultBaseUrl: "https://api.groq.com/openai/v1",
    name: "Groq",
    tag: "Low-latency inference from Groq",
  },
  {
    aliases: ["local"],
    keyless: true,
    name: "Local model server",
    tag: "A model server on your own machine",
  },
  {
    aliases: ["minimax-cn"],
    keyUrl:
      "https://www.minimaxi.com/user-center/basic-information/interface-key",
    keySteps: "console",
    defaultBaseUrl: "https://api.minimaxi.com/v1",
    name: "MiniMax 中国站",
    tag: "MiniMax models for the China region",
  },
  {
    aliases: ["nvidia"],
    keyUrl: "https://build.nvidia.com/models",
    keySteps: "console",
    defaultBaseUrl: "https://integrate.api.nvidia.com/v1",
    name: "NVIDIA NIM",
    tag: "Inference with NVIDIA NIM",
  },
  {
    aliases: ["ollama"],
    keyless: true,
    name: "Ollama",
    tag: "Local models through Ollama",
  },
  {
    aliases: ["openai", "openai-responses", "openai_responses"],
    keyUrl: "https://platform.openai.com/api-keys",
    keySteps: "console",
    defaultBaseUrl: "https://api.openai.com/v1",
    name: "OpenAI",
    tag: "GPT models from OpenAI",
  },
  {
    aliases: ["oasp"],
    keyless: true,
    defaultBaseUrl: "ws://127.0.0.1:8000/v1/oasp/ws",
    name: "OASP",
    tag: "Stateful Agent Serving Protocol (ws://, wss://, unix://)",
  },
  {
    aliases: ["openai_compatible"],
    keyless: true,
    name: "Local model server",
    tag: "A model server on your own machine",
  },
  {
    aliases: ["openrouter"],
    keyUrl: "https://openrouter.ai/keys",
    keySteps: "console",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    name: "OpenRouter",
    tag: "Multiple model providers through OpenRouter",
  },
  {
    aliases: ["r9s"],
    keyless: true,
    name: "R9S",
    tag: "Custom model service configured as r9s",
  },
  {
    aliases: ["vertex", "vertex-anthropic", "vertex_anthropic"],
    keyUrl:
      "https://cloud.google.com/vertex-ai/generative-ai/docs/start/api-keys",
    keySteps: "account",
    defaultBaseUrl: "https://aiplatform.googleapis.com",
    name: "Google Vertex AI",
    tag: "Models through Google Cloud Vertex AI",
  },
  {
    aliases: ["vllm"],
    keyless: true,
    name: "vLLM",
    tag: "An OpenAI-compatible vLLM server",
  },
];

/** The first six are the curated first-run choices; everything remains
 * available under More providers in this stable order. */
export function orderedProviderFamilies(
  catalog: LlmCatalogResult,
): CatalogFamily[] {
  const sorted = [...catalog.families].sort((left, right) => {
    const difference = providerRank(left.id) - providerRank(right.id);
    return difference || left.id.localeCompare(right.id);
  });
  return sorted;
}

export function providerPresentation(familyId: string) {
  const provider = PROVIDERS.find((candidate) =>
    candidate.aliases.some((alias) => alias === familyId),
  );
  return provider
    ? { name: provider.name, tag: provider.tag }
    : {
        name: familyId.replaceAll(/[-_]/g, " "),
        tag: "Model service supplied by the server catalog",
      };
}

// N16/T-0781: turn Core's classified error into a next step in the user's
// language. Narrow patterns only; an unmatched error stays raw (fail-open).
export type OnboardingErrorGuidance = "auth" | "quota" | "network";

export function onboardingErrorGuidance(
  error: string,
): OnboardingErrorGuidance | null {
  if (/authentication failed|http 401|invalid[_ ]api[_ ]key/i.test(error))
    return "auth";
  if (/quota exhausted|http 402|insufficient balance|billing/i.test(error))
    return "quota";
  if (
    /tcp connect error|connection refused|dns error|failed to send request|timed out/i.test(
      error,
    )
  )
    return "network";
  return null;
}

/** Ultra-conservative key → family recognition: only distinctive prefixes,
 * never a generic sk-… (OpenAI, DeepSeek and others share it). */
export function recognizeProviderFromKey(key: string): string | null {
  if (/^sk-ant-\S{10,}$/.test(key.trim())) return "anthropic";
  return null;
}

export interface ProviderKeyGuide {
  keyUrl?: string;
  keySteps?: KeySteps;
  defaultBaseUrl?: string;
  keyless?: true;
}

/** Key-page guidance for one catalog family; absent when the server
 * supplies an unknown family (never invent links for it). */
export function providerKeyGuide(familyId: string): ProviderKeyGuide | null {
  const provider = PROVIDERS.find((candidate) =>
    candidate.aliases.some((alias) => alias === familyId),
  );
  if (!provider || (!provider.keyUrl && !provider.keyless)) return null;
  return {
    ...(provider.keyUrl ? { keyUrl: provider.keyUrl } : {}),
    ...(provider.keySteps ? { keySteps: provider.keySteps } : {}),
    ...(provider.defaultBaseUrl
      ? { defaultBaseUrl: provider.defaultBaseUrl }
      : {}),
    ...(provider.keyless ? { keyless: provider.keyless } : {}),
  };
}

/** A coding plan's runs have no per-token price, whatever the server estimates. */
export function isSubscriptionPlan(familyId: string | undefined): boolean {
  return PROVIDERS.some(
    (candidate) =>
      candidate.plan && candidate.aliases.some((alias) => alias === familyId),
  );
}

function providerRank(familyId: string) {
  const index = PROVIDERS.findIndex((candidate) =>
    candidate.aliases.some((alias) => alias === familyId),
  );
  return index < 0 ? PROVIDERS.length : index;
}
