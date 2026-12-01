import { describe, expect, it } from "vitest";
import {
  parseLlmCatalogResult,
  parseProfileLlmConfigResult,
} from "@octos-org/octoscode-client/onboarding";

import { publicModel, wireModel } from "./fixtures/model-profile.ts";

describe("solo onboarding transport contract", () => {
  it("projects the server-owned provider catalog into bounded arrays", () => {
    const model = {
      id: "deepseek-chat",
      rates: { input: 0.1, output: 0.5 },
      supports_vision: false,
      supports_tools: true,
      endpoints: [
        {
          id: "openrouter",
          label: "OpenRouter",
          base_url: "https://openrouter.ai/api/v1",
          api_key_env: "OPENROUTER_API_KEY",
          api_type: "openai",
        },
      ],
    };
    const family = { env: "DEEPSEEK_API_KEY", models: [model] };
    const { rates, ...wireModel } = model;
    const parsed = parseLlmCatalogResult({
      families: {
        deepseek: { ...family, models: [{ ...wireModel, ...rates }] },
      },
    });
    expect(parsed).toEqual({ families: [{ id: "deepseek", ...family }] });
  });

  it("rejects a malformed endpoint instead of guessing its identity", () => {
    expect(
      parseLlmCatalogResult({
        families: {
          deepseek: {
            env: "DEEPSEEK_API_KEY",
            models: [{ id: "deepseek-chat", endpoints: [{ id: 9 }] }],
          },
        },
      }),
    ).toBeNull();
  });

  it("accepts a catalog-advertised keyless provider family", () => {
    const model = { id: "qwen3", endpoints: [] };
    const family = { env: "", models: [model] };
    const unpriced = { ...family, models: [{ ...model, input: 0, output: 0 }] };
    expect(parseLlmCatalogResult({ families: { ollama: unpriced } })).toEqual({
      families: [{ id: "ollama", ...family }],
    });
  });

  it("decodes the secret-free detailed profile configuration", () => {
    const selected = publicModel("zai", "glm-5.3-flash", true);
    const alternate = publicModel("deepseek", "deepseek-v4-pro", false);
    const withSecrets = (model: typeof selected) => ({
      ...wireModel(model),
      api_key: "nested-secret",
      route: { ...model.route, api_key: "nested-secret" },
    });
    const primary = withSecrets(selected);
    const fallback = withSecrets(alternate);
    const parsed = parseProfileLlmConfigResult({
      profile_id: "coding",
      primary,
      fallbacks: [fallback],
      llm: { primary, fallbacks: [fallback] },
      api_key: "top-level-secret",
    });

    expect(parsed).toEqual({
      profile_id: "coding",
      primary: { ...selected, edit_blocked: true },
      fallbacks: [{ ...alternate, edit_blocked: true }],
    });
  });
});
