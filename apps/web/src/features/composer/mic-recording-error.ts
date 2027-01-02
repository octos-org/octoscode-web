import type { UiText } from "../preferences/ui-text.tsx";

/**
 * getUserMedia/MediaRecorder failures mean different things: only
 * NotAllowedError/SecurityError is a permission denial, while missing
 * hardware, a busy device, or a recorder start failure are not.
 */
export function micRecordingErrorMessage(error: unknown, t: UiText): string {
  console.error("Microphone recording could not start:", error);
  const name =
    error !== null &&
    typeof error === "object" &&
    "name" in error &&
    typeof error.name === "string"
      ? error.name
      : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return t("Microphone access was denied. Check your browser permissions.");
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return t("No microphone was found. Connect a microphone and try again.");
  }
  if (name === "NotReadableError" || name === "AbortError") {
    return t(
      "The microphone is busy or could not be read. Close other apps using it and try again.",
    );
  }
  return t(
    "Could not start microphone recording. Try again or upload an audio clip instead.",
  );
}
