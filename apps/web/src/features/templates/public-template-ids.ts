import type { CHAT_TEMPLATES, TASK_TEMPLATES } from "./task-templates.ts";

type PublicTemplateId = (
  typeof TASK_TEMPLATES | typeof CHAT_TEMPLATES
)[number]["id"];

// Preferences validate stored IDs before connecting. Keep the prompts and
// previews in the workspace chunk; typechecking keeps these IDs in sync.
const publicTemplateIds = {
  "explain-repository": true,
  "fix-bug": true,
  "review-changes": true,
  "repository-health": true,
  "weekly-report": true,
  "research-report": true,
  "presentation-deck": true,
  "single-page-site": true,
  "tidy-spreadsheet": true,
  "research-topic": true,
  "polish-writing": true,
  "slide-outline": true,
  "chat-summarize-document": true,
  "chat-weekly-report": true,
  "chat-tidy-csv": true,
  "chat-slide-outline": true,
  "chat-revise-notice": true,
  "chat-sales-totals": true,
  "chat-meeting-minutes": true,
  "chat-one-page-brief": true,
  "chat-check-policy": true,
} satisfies Record<PublicTemplateId, true>;

export function isPublicTemplateId(id: string): boolean {
  return Object.hasOwn(publicTemplateIds, id);
}
