import { isRecord, type RpcNotification } from "./rpc.ts";
import { isProtocolUuid as isPreviewId } from "./protocol-id.ts";
import {
  CORE_UI_FEATURES,
  CORE_UI_METHODS,
} from "./generated/core-contract.ts";
import type {
  ApprovalRequested,
  UiProtocolCapabilities,
  UserQuestion,
  UserQuestionRequested,
} from "./types.ts";

export function supportsMethod(
  capabilities: UiProtocolCapabilities | undefined,
  method: string,
): boolean {
  if (!capabilities?.supported_methods.includes(method)) return false;
  return !(capabilities.unsupported ?? []).some(
    (entry) => entry.method === method,
  );
}

export const TURN_STEER_ACTIVE_ONLY = "turn.steer_active_only.v1";

export function supportsFeature(
  capabilities: UiProtocolCapabilities | undefined,
  feature: string,
): boolean {
  return capabilities?.supported_features?.includes(feature) ?? false;
}

export function supportsTurnStateGet(
  capabilities: UiProtocolCapabilities | undefined,
): boolean {
  return (
    supportsMethod(capabilities, CORE_UI_METHODS.TURN_STATE_GET) &&
    supportsFeature(capabilities, CORE_UI_FEATURES.TURN_STATE_GET_V1)
  );
}

export function parseApprovalRequested(
  notification: RpcNotification,
): ApprovalRequested | null {
  if (notification.method !== CORE_UI_METHODS.APPROVAL_REQUESTED) return null;
  const value = notification.params;
  if (
    !isRecord(value) ||
    typeof value.session_id !== "string" ||
    typeof value.approval_id !== "string" ||
    typeof value.turn_id !== "string" ||
    typeof value.tool_name !== "string" ||
    typeof value.title !== "string" ||
    typeof value.body !== "string"
  ) {
    return null;
  }

  return {
    sessionId: value.session_id,
    approvalId: value.approval_id,
    turnId: value.turn_id,
    toolName: value.tool_name,
    title: value.title,
    body: value.body,
    ...(typeof value.topic === "string" ? { topic: value.topic } : {}),
    ...(typeof value.approval_kind === "string"
      ? { approvalKind: value.approval_kind }
      : {}),
    ...(typeof value.risk === "string" ? { risk: value.risk } : {}),
    ...(typeof value.suggested_scope === "string"
      ? { suggestedScope: value.suggested_scope }
      : {}),
    ...(value.typed_details === undefined
      ? {}
      : { typedDetails: value.typed_details }),
    ...(value.render_hints === undefined
      ? {}
      : { renderHints: value.render_hints }),
  };
}

/** Normalize an Octos 3.0 slim `PendingApproval` payload into the 2.x notification shape. */
export function normalizeSlimApprovalPayload(
  payload: unknown,
  base: Record<string, unknown> = {},
): Record<string, unknown> | null {
  if (!isRecord(payload)) return null;
  const approvalId =
    typeof payload.request_id === "string"
      ? payload.request_id
      : typeof payload.approval_id === "string"
        ? payload.approval_id
        : null;
  if (!approvalId) return null;
  const sessionId =
    typeof base.session_id === "string"
      ? base.session_id
      : typeof payload.session_id === "string"
        ? payload.session_id
        : undefined;
  const turnId =
    typeof base.turn_id === "string"
      ? base.turn_id
      : typeof payload.turn_id === "string"
        ? payload.turn_id
        : undefined;
  const toolName =
    typeof payload.tool_name === "string" ? payload.tool_name : "Tool";
  const input = isRecord(payload.input) ? payload.input : undefined;
  const cmd =
    typeof input?.cmd === "string"
      ? input.cmd
      : typeof input?.command === "string"
        ? input.command
        : undefined;
  const filePath =
    typeof input?.path === "string"
      ? input.path
      : typeof input?.file_path === "string"
        ? input.file_path
        : undefined;
  const summary =
    typeof payload.summary === "string" && payload.summary
      ? payload.summary
      : toolName;
  const body =
    filePath && !summary.includes(filePath)
      ? `${summary} (${filePath})`
      : summary;
  const typedDetails = input
    ? {
        ...input,
        ...(cmd
          ? {
              command: {
                command_line: cmd,
                ...(typeof input.cwd === "string" ? { cwd: input.cwd } : {}),
              },
            }
          : {}),
      }
    : payload.input;
  return {
    ...base,
    ...(sessionId ? { session_id: sessionId } : {}),
    ...(turnId ? { turn_id: turnId } : {}),
    approval_id: approvalId,
    tool_name: toolName,
    title: typeof payload.title === "string" ? payload.title : toolName,
    body: typeof payload.body === "string" ? payload.body : body,
    ...(typeof payload.suggested_scope === "string"
      ? { suggested_scope: payload.suggested_scope }
      : {}),
    ...(typedDetails === undefined ? {} : { typed_details: typedDetails }),
  };
}

/** Normalize an Octos 3.0 slim `PendingUserQuestion` payload into the 2.x notification shape. */
export function normalizeSlimUserQuestionPayload(
  payload: unknown,
  base: Record<string, unknown> = {},
): Record<string, unknown> | null {
  if (!isRecord(payload)) return null;
  const questionId =
    typeof payload.request_id === "string"
      ? payload.request_id
      : typeof payload.question_id === "string"
        ? payload.question_id
        : null;
  if (!questionId || !Array.isArray(payload.questions)) return null;
  const sessionId =
    typeof base.session_id === "string"
      ? base.session_id
      : typeof payload.session_id === "string"
        ? payload.session_id
        : undefined;
  const turnId =
    typeof base.turn_id === "string"
      ? base.turn_id
      : typeof payload.turn_id === "string"
        ? payload.turn_id
        : undefined;
  const questions = payload.questions.filter(isRecord).map((item, index) => {
    const rawOptions = Array.isArray(item.options) ? item.options : [];
    const options = rawOptions
      .map((option) => {
        if (typeof option === "string") {
          return { label: option, description: "" };
        }
        if (
          isRecord(option) &&
          typeof option.label === "string" &&
          typeof option.description === "string"
        ) {
          return { label: option.label, description: option.description };
        }
        return null;
      })
      .filter(
        (option): option is { label: string; description: string } =>
          option !== null,
      );
    const header =
      typeof item.header === "string" && item.header
        ? item.header
        : typeof item.id === "string" && item.id
          ? item.id
          : `Question ${index + 1}`;
    const question = typeof item.question === "string" ? item.question : "";
    return {
      header,
      question,
      options,
      multi_select: item.multi_select === true,
      allow_free_text:
        typeof item.allow_free_text === "boolean" ? item.allow_free_text : true,
    };
  });
  if (!questions.length) return null;
  const title =
    typeof payload.title === "string" && payload.title
      ? payload.title
      : questions[0]!.question || "Question";
  const body = typeof payload.body === "string" ? payload.body : "";
  return {
    ...base,
    ...(sessionId ? { session_id: sessionId } : {}),
    ...(turnId ? { turn_id: turnId } : {}),
    question_id: questionId,
    title,
    body,
    questions,
  };
}

export function userQuestionResolutionId(
  notification: RpcNotification,
): string | null {
  if (
    notification.method !== "user_question/answered" &&
    notification.method !== "user_question/cancelled"
  ) {
    return null;
  }
  if (!isRecord(notification.params)) return null;
  if (typeof notification.params.question_id === "string")
    return notification.params.question_id;
  if (typeof notification.params.request_id === "string")
    return notification.params.request_id;
  return null;
}

export function approvalResolutionId(
  notification: RpcNotification,
): string | null {
  if (
    notification.method !== CORE_UI_METHODS.APPROVAL_DECIDED &&
    notification.method !== CORE_UI_METHODS.APPROVAL_AUTO_RESOLVED &&
    notification.method !== CORE_UI_METHODS.APPROVAL_CANCELLED
  ) {
    return null;
  }
  return isRecord(notification.params) &&
    typeof notification.params.approval_id === "string"
    ? notification.params.approval_id
    : null;
}

export function approvalDiffPreviewId(
  approval: Pick<ApprovalRequested, "typedDetails">,
): string | null {
  if (!isRecord(approval.typedDetails)) return null;
  const diff = approval.typedDetails.diff;
  return isRecord(diff) && isPreviewId(diff.preview_id)
    ? diff.preview_id
    : null;
}

/** Finds only contract-defined preview locations; it never recursively scrapes prose. */
export function notificationDiffPreviewId(
  notification: RpcNotification,
): string | null {
  if (notification.method === CORE_UI_METHODS.APPROVAL_REQUESTED) {
    const approval = parseApprovalRequested(notification);
    return approval ? approvalDiffPreviewId(approval) : null;
  }
  if (notification.method === CORE_UI_METHODS.PROGRESS_UPDATED) {
    return progressPreviewId(notification.params);
  }
  if (notification.method !== CORE_UI_METHODS.PROJECTION_ENVELOPE) return null;
  const envelope = notification.params;
  if (!isRecord(envelope) || !isRecord(envelope.payload)) return null;
  const data = envelope.payload.data;
  return progressPreviewId(data);
}

/** One file a tool wrote, edited or deleted, as Core reports it. */
export interface FileMutationNotice {
  sessionId: string | null;
  turnId: string | null;
  /** As the tool named it: relative to the Session's workspace, or absolute. */
  path: string;
  operation: "create" | "write" | "modify" | "delete";
  previewId: string | null;
  bytesWritten: number | null;
}

const FILE_MUTATION_OPERATIONS = ["create", "write", "modify", "delete"];

/**
 * The `file_mutation` progress notice, live or inside a projection envelope.
 * An operation this build does not know reads as Core's own default, modify.
 */
export function parseFileMutationNotice(
  notification: RpcNotification,
): FileMutationNotice | null {
  let scope: unknown;
  let data: unknown;
  if (notification.method === CORE_UI_METHODS.PROGRESS_UPDATED) {
    scope = notification.params;
    data = notification.params;
  } else if (notification.method === CORE_UI_METHODS.PROJECTION_ENVELOPE) {
    scope = notification.params;
    data =
      isRecord(scope) && isRecord(scope.payload) ? scope.payload.data : null;
  } else return null;
  if (!isRecord(data)) return null;
  const metadata = isRecord(data.metadata) ? data.metadata : data;
  const mutation = metadata.file_mutation;
  if (!isRecord(mutation) || typeof mutation.path !== "string") return null;
  const path = mutation.path.trim();
  if (!path || path.length > 4_096 || /\p{Cc}/u.test(path)) return null;
  const operation = FILE_MUTATION_OPERATIONS.includes(
    mutation.operation as string,
  )
    ? (mutation.operation as FileMutationNotice["operation"])
    : "modify";
  const text = (value: unknown) =>
    typeof value === "string" && value ? value : null;
  const record = isRecord(scope) ? scope : {};
  return {
    sessionId: text(record.session_id),
    turnId: text(record.turn_id),
    path,
    operation,
    previewId: isPreviewId(mutation.preview_id) ? mutation.preview_id : null,
    bytesWritten:
      typeof mutation.bytes_written === "number" &&
      Number.isSafeInteger(mutation.bytes_written) &&
      mutation.bytes_written >= 0
        ? mutation.bytes_written
        : null,
  };
}

function progressPreviewId(value: unknown): string | null {
  if (!isRecord(value)) return null;
  const metadata = isRecord(value.metadata) ? value.metadata : value;
  const mutation = isRecord(metadata.file_mutation)
    ? metadata.file_mutation
    : null;
  return mutation && isPreviewId(mutation.preview_id)
    ? mutation.preview_id
    : null;
}

export function parseUserQuestionRequested(
  notification: RpcNotification,
): UserQuestionRequested | null {
  if (notification.method !== CORE_UI_METHODS.USER_QUESTION_REQUESTED)
    return null;
  const value = notification.params;
  if (
    !isRecord(value) ||
    typeof value.session_id !== "string" ||
    typeof value.question_id !== "string" ||
    typeof value.turn_id !== "string" ||
    typeof value.title !== "string" ||
    typeof value.body !== "string" ||
    !Array.isArray(value.questions)
  ) {
    return null;
  }

  const questions = value.questions.map(parseQuestion);
  if (questions.some((question) => question === null)) return null;
  return {
    sessionId: value.session_id,
    questionId: value.question_id,
    turnId: value.turn_id,
    title: value.title,
    body: value.body,
    questions: questions as UserQuestion[],
    ...(typeof value.topic === "string" ? { topic: value.topic } : {}),
  };
}

function parseQuestion(value: unknown): UserQuestion | null {
  if (
    !isRecord(value) ||
    typeof value.header !== "string" ||
    typeof value.question !== "string" ||
    !Array.isArray(value.options)
  ) {
    return null;
  }

  const options = value.options.map((option) => {
    if (
      !isRecord(option) ||
      typeof option.label !== "string" ||
      typeof option.description !== "string"
    ) {
      return null;
    }
    return { label: option.label, description: option.description };
  });
  if (options.some((option) => option === null)) return null;

  return {
    header: value.header,
    question: value.question,
    options: options as Array<{ label: string; description: string }>,
    multiSelect: value.multi_select === true,
    allowFreeText: value.allow_free_text === true,
  };
}
