import type {
  LlmCatalogResult,
  ProfileLlmConfigResult,
  ProfileLlmModel,
} from "@octos-org/octoscode-client/protocol";
import { isSubscriptionPlan } from "../onboarding/provider-presentation.ts";
import type { UiText } from "../preferences/ui-text.tsx";
import { formatTokenCount } from "./session-usage.ts";

export interface ModelFacts {
  rates?: { input: number; output: number };
  subscription?: true;
  contextWindow?: number;
  maxOutput?: number;
  imagesStripped?: true;
  vision?: boolean | undefined;
  tools?: boolean | undefined;
}

export function modelFacts(
  model: Pick<ProfileLlmModel, "model" | "provider" | "family" | "route">,
  catalog: LlmCatalogResult | null,
  config: ProfileLlmConfigResult,
): ModelFacts {
  const family = model.family ?? model.provider;
  const catalogFamily = catalog?.families.find((entry) => entry.id === family);
  const listed = catalogFamily?.models.find(
    (entry) => entry.id === model.model,
  );
  const matches = [
    ...(config.primary ? [config.primary] : []),
    ...config.fallbacks,
  ].filter(
    (entry) =>
      entry.family_id === family &&
      entry.model_id === model.model &&
      (entry.route.route_id ?? "") === (model.route ?? ""),
  );
  const configured = matches.length === 1 ? matches[0] : undefined;
  // Provider declarations apply to the official route only. A custom server
  // can serve a different model under the same family and model ID.
  const route = configured?.route;
  const official =
    route &&
    (!route.base_url ||
      route.base_url.replace(/\/+$/, "") ===
        catalogFamily?.default_base_url?.replace(/\/+$/, "")) &&
    (!route.route_id ||
      route.route_id === "official" ||
      route.route_id === family);
  const stripsImages = configured?.model_hints?.lacks_vision === true;
  // Core resolves the configured window ahead of the catalog's.
  const contextWindow = configured?.context_window ?? listed?.context_window;
  return {
    ...(official && isSubscriptionPlan(family)
      ? { subscription: true as const }
      : official && listed?.rates
        ? { rates: listed.rates }
        : {}),
    ...(contextWindow ? { contextWindow } : {}),
    ...(listed?.max_output ? { maxOutput: listed.max_output } : {}),
    ...(stripsImages ? { imagesStripped: true } : {}),
    vision: stripsImages
      ? false
      : official
        ? listed?.supports_vision
        : undefined,
    tools: official ? listed?.supports_tools : undefined,
  };
}

/** Compare the same unit and token direction across configured routes. */
export function modelPriceLabels(
  facts: ModelFacts,
  reference: ModelFacts,
  t: UiText,
  locale: string,
): string[] {
  if (facts.subscription) return [t("Subscription plan")];
  const rates = facts.rates;
  if (!rates) return [t("Price unknown")];
  const number = new Intl.NumberFormat(locale, { maximumSignificantDigits: 4 });
  const labels = [
    t("USD per 1M tokens · {input} input · {output} output", {
      input: number.format(rates.input),
      output: number.format(rates.output),
    }),
  ];
  if (
    reference.rates &&
    reference.rates.output > 0 &&
    reference.rates.output !== rates.output
  ) {
    const ratio = rates.output / reference.rates.output;
    if (Number.isFinite(ratio))
      labels.push(
        t("{ratio}× default model’s output price", {
          ratio: number.format(ratio),
        }),
      );
  }
  return labels;
}

export function modelCapabilityLabels(facts: ModelFacts, t: UiText): string[] {
  const vision = facts.imagesStripped
    ? t("Images not sent")
    : facts.vision === true
      ? t("Accepts images")
      : facts.vision === false
        ? t("No image input")
        : t("Image support unknown");
  const tools =
    facts.tools === true
      ? t("Can call tools")
      : facts.tools === false
        ? t("No tool calling")
        : t("Tool support unknown");
  return [vision, tools];
}

export function modelFactLabels(
  facts: ModelFacts,
  t: UiText,
  locale: string,
): string[] {
  return [
    ...(facts.contextWindow
      ? [
          t("{count} token context", {
            count: formatTokenCount(facts.contextWindow, locale),
          }),
        ]
      : []),
    ...(facts.maxOutput
      ? [
          t("{count} token max output", {
            count: formatTokenCount(facts.maxOutput, locale),
          }),
        ]
      : []),
    ...modelCapabilityLabels(facts, t),
  ];
}
