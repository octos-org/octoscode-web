import type {
  LlmSelection,
  LocalModelService,
} from "@octos-org/octoscode-client/onboarding";

const services = {
  ollama: {
    label: "Ollama",
    family: "ollama",
    route: "ollama",
    baseUrl: "http://127.0.0.1:11434/v1",
  },
  lm_studio: {
    label: "LM Studio",
    family: "local",
    route: "lm-studio",
    baseUrl: "http://127.0.0.1:1234/v1",
  },
} as const;

export type LocalModelChoice = { service: LocalModelService; id: string };

export function localModelSelection(choice: LocalModelChoice): LlmSelection {
  const service = services[choice.service];
  return {
    family_id: service.family,
    model_id: choice.id,
    route: {
      route_id: service.route,
      label: service.label,
      base_url: service.baseUrl,
      api_key_env: "",
      api_type: "openai",
    },
  };
}

export function localServiceName(service: LocalModelService) {
  return services[service].label;
}
