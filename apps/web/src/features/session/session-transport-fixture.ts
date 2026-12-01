import type {
  ConnectionStatus,
  RpcNotification,
} from "@octos-org/octoscode-client";

/** In-memory session transport shared by foreground, background and pooled clients. */
export class SessionTransport {
  status: ConnectionStatus;
  disconnectCount = 0;
  private readonly statuses = new Set<(status: ConnectionStatus) => void>();
  private readonly notifications = new Set<(event: RpcNotification) => void>();

  constructor(status: ConnectionStatus = "connected") {
    this.status = status;
  }

  disconnect() {
    this.disconnectCount += 1;
    this.setStatus("disconnected");
  }

  setStatus(status: ConnectionStatus) {
    this.status = status;
    // Records may change subscriptions while an event is being delivered.
    for (const listener of Array.from(this.statuses)) listener(status);
  }

  subscribeStatus(listener: (status: ConnectionStatus) => void) {
    this.statuses.add(listener);
    listener(this.status);
    return () => this.statuses.delete(listener);
  }

  subscribeErrors() {
    return () => undefined;
  }

  subscribeNotifications(listener: (event: RpcNotification) => void) {
    this.notifications.add(listener);
    return () => this.notifications.delete(listener);
  }

  emit(event: RpcNotification) {
    for (const listener of Array.from(this.notifications)) listener(event);
  }
}
