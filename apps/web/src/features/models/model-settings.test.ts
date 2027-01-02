import { expect, it, vi } from "vitest";
import { OctosUiClient } from "@octos-org/octospace-client";
import {
  MODEL_SETTINGS_METHODS,
  ModelSettingsController,
  type ModelSettingsDraft,
  type ModelSettingsState,
} from "./model-settings.ts";
import { appuiCaps } from "../../test-fixtures/caps.ts";

const draft: ModelSettingsDraft = {
  familyId: " zai-coding ",
  modelId: " glm-5.3-flash ",
  route: {
    routeId: " official ",
    label: " Coding plan ",
    baseUrl: " https://api.z.ai/api/anthropic ",
    apiKeyEnv: " ZAI_CODING_API_KEY ",
    apiType: " anthropic ",
  },
  setPrimary: true,
};

it("stops after a failed probe and redacts provider echoes", async () => {
  const client = new OctosUiClient({ endpoint: "ws://server.test/ui" });
  const upsert = vi.spyOn(client, "upsertLlmProfile");
  vi.spyOn(client, "testLlmProfile").mockResolvedValue({
    profile_id: "coding",
    applied: false,
    message: "Bearer secret-plan-key rejected",
    error: "api_key=secret-plan-key is invalid",
  });
  const published: ModelSettingsState[] = [];
  const controller = new ModelSettingsController({
    client: () => client,
    profileId: () => "coding",
    publish: (state) => published.push(state),
  });
  const methods = Object.values(MODEL_SETTINGS_METHODS);
  controller.configureCapabilities(appuiCaps({ methods }));
  expect(await controller.save(draft, "secret-plan-key")).toBeNull();

  expect(upsert).not.toHaveBeenCalled();
  expect(controller.snapshot.error).toContain("[redacted]");
  expect(JSON.stringify(published)).not.toContain("secret-plan-key");

  expect(controller.snapshot.phase).toBe("idle");
});
