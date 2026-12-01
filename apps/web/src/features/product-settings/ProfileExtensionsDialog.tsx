import type { ComponentProps } from "react";
import { SkillWorkflowsDialog } from "../skills/SkillWorkflowsDialog.tsx";
import { SkillsDialog } from "../skills/SkillsDialog.tsx";
import { ResearchDialog } from "../research/ResearchDialog.tsx";

/** Deferred Profile settings surfaces share scope/locks, not runtime state. */
export function ProfileExtensionsDialog({
  mode,
  sessionId,
  onDraft,
  ...props
}: ComponentProps<typeof SkillsDialog> & {
  mode: "skills" | "research" | "workflows";
  sessionId: string;
  onDraft: (text: string) => void;
}) {
  if (mode === "workflows")
    return (
      <SkillWorkflowsDialog
        {...props}
        sessionId={sessionId}
        onDraft={onDraft}
      />
    );
  return mode === "skills" ? (
    <SkillsDialog {...props} />
  ) : (
    <ResearchDialog {...props} />
  );
}
