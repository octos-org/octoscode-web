import type { ComponentProps } from "react";
import { SkillWorkflowsDialog } from "../skills/SkillWorkflowsDialog.tsx";
import { SkillsDialog } from "../skills/SkillsDialog.tsx";

/** Deferred Profile settings surfaces share scope/locks, not runtime state. */
export function ProfileExtensionsDialog({
  mode,
  sessionId,
  onDraft,
  ...props
}: ComponentProps<typeof SkillsDialog> & {
  mode: "skills" | "workflows";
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
  return <SkillsDialog {...props} />;
}
