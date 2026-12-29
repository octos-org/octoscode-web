/** Core ReasoningEffortLevel, not provider identity or a token budget. */
export type ReasoningEffort = "none" | "low" | "medium" | "high" | "max";

export function reasoningEffort(value: unknown): ReasoningEffort | undefined {
  if (value === "off" || value === "none") return "none";
  if (value === "med") return "medium";
  if (value === "xhigh") return "max";
  return value === "low" ||
    value === "medium" ||
    value === "high" ||
    value === "max"
    ? value
    : undefined;
}

export const REASONING_CHOICES = [
  { value: "", label: "Profile default", hint: "Follow profile settings" },
  { value: "none", label: "Off", hint: "Direct answers" },
  { value: "low", label: "Low", hint: "Quick checks" },
  { value: "medium", label: "Medium", hint: "Everyday tasks" },
  { value: "high", label: "High", hint: "Complex problems" },
  { value: "max", label: "Maximum", hint: "Most thorough, takes longer" },
] as const;
