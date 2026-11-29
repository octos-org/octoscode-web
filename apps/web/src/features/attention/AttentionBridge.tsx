import type { UiProtocolCapabilities } from "@octos-org/octoscode-client/protocol";
import { ScheduledRunNotifications } from "./ScheduledRunNotifications.tsx";
import { useEffect, useSyncExternalStore } from "react";
import type { AttentionSettings } from "./desktop-notifications.ts";
import { useAttention, type AttentionInput } from "./use-attention.ts";

interface AttentionBridgeProps extends AttentionInput {
  authorityKey: string;
  cronCapabilities: UiProtocolCapabilities | undefined;
  onSettingsChange: (settings: AttentionSettings | null) => void;
}

/** Loaded after authentication; no notification code is needed at the gate. */
export function AttentionBridge({
  onSettingsChange,
  authorityKey,
  cronCapabilities,
  ...input
}: AttentionBridgeProps) {
  const { settings, notify } = useAttention(input);
  const hidden = useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState === "hidden",
  );
  useEffect(() => {
    onSettingsChange(settings);
  }, [onSettingsChange, settings]);
  useEffect(() => () => onSettingsChange(null), [onSettingsChange]);
  return hidden &&
    settings.enabled &&
    input.client &&
    cronCapabilities &&
    input.selectedSession ? (
    <ScheduledRunNotifications
      key={JSON.stringify([authorityKey, input.selectedSession.sessionId])}
      client={input.client}
      capabilities={cronCapabilities}
      sessionId={input.selectedSession.sessionId}
      sessions={input.sessions}
      notify={notify}
    />
  ) : null;
}

function subscribeVisibility(listener: () => void) {
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
}
