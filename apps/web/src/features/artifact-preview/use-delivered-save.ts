import { useRef, useState } from "react";
import {
  MAX_EDIT_BYTES,
  OctosUiProtocolError,
  isRecord,
  type DeliveredTextChange,
  type DeliveredTextCommands,
} from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import { randomUUID } from "../../shared/uuid.ts";

// A retry after a lost receipt must use the original operation ID and bytes.
export function useDeliveredSave(
  reference: string,
  revision: string,
  commands: DeliveredTextCommands,
  writable: boolean,
  onSaved: (text: string, revision: string) => void,
) {
  const t = useUiText();
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<DeliveredTextChange | null>(null);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const sending = useRef(false);
  async function save(text: string) {
    if (!writable || sending.current || conflict) return;
    const bytes = new TextEncoder().encode(text);
    if (bytes.length > MAX_EDIT_BYTES || bytes.includes(0)) {
      setError(t("Use UTF-8 text up to 256 KiB."));
      return;
    }
    const change = pending ?? {
      expectedRevision: revision,
      operationId: randomUUID(),
      contentBase64: btoa(
        Array.from(bytes, (b) => String.fromCharCode(b)).join(""),
      ),
    };
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const revision = await commands.save(reference, change);
      onSaved(text, revision);
    } catch (cause) {
      const kind =
        cause instanceof OctosUiProtocolError && isRecord(cause.data)
          ? cause.data.kind
          : null;
      if (kind === "artifact_edit_conflict") {
        setConflict(true);
        setPending(null);
        setError(
          t(
            "The original changed. Your draft is still here. Copy your changes before reloading.",
          ),
        );
      } else if (kind === "artifact_edit_busy") {
        setPending(null);
        setError(
          t("The workspace is busy. Try saving again when the work finishes."),
        );
      } else if (
        kind === "artifact_edit_denied" ||
        kind === "artifact_not_editable" ||
        kind === "artifact_edit_invalid_content" ||
        kind === "artifact_edit_operation_mismatch"
      ) {
        setConflict(true);
        setPending(null);
        setError(t("The server refused the edit. Your draft is still here."));
      } else {
        setPending(change);
        setError(
          t("Save not confirmed. Retry the same save to check its outcome."),
        );
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  return { busy, pending, conflict, error, save };
}
