import type { ReactNode } from "react";
import type {
  PermissionNetworkPolicy,
  PermissionProfileMode,
} from "@octos-org/octoscode-client/protocol";

/**
 * Presentation contracts for the session-level controls.
 *
 * These types intentionally contain no Octos method names. The product adapter
 * projects server-advertised capabilities and confirmed runtime state into
 * these props; the controls only render that projection and report intent.
 */

export type ControlState =
  | { status: "unavailable" }
  | { status: "loading" }
  | { status: "ready" }
  | { status: "error"; message: string };

export interface SessionPermissionOption {
  /** Stable server-provided identity for this whole preset. */
  id: string;
  /** Server vocabulary, retained so the adapter can submit the exact option. */
  mode: PermissionProfileMode;
  /** Network policy belonging to this preset; it is never changed separately. */
  network: PermissionNetworkPolicy;
  /** Human-facing filesystem/mode label. */
  modeLabel: string;
  /** Human-facing network label. */
  networkLabel: string;
  /** Explanation of this legal mode/network combination. */
  description?: string;
  /** The first permission reported for this session, not the current selection. */
  isDefault?: boolean;
  /** Required fail-closed risk classification. */
  risk: "standard" | "dangerous";
}

export interface PermissionControlLabels {
  menu: string;
  loading: string;
  unavailable: string;
  select: string;
  empty: string;
  retry: string;
}

export interface PermissionRiskCopy {
  title: string;
  description: string;
  accessLabel: string;
  networkLabel: string;
  acknowledgement: string;
  /** Why the confirm button is inert until the box is ticked. */
  hint?: string;
  cancel: string;
  confirm: string;
}

export interface ModelOption {
  id: string;
  name: string;
  description?: string;
  /** Short facts the server can prove about this model, as display text. */
  facts?: readonly string[];
  /** False keeps a catalog entry visible but impossible to submit. */
  available: boolean;
  unavailableReason?: string;
}

export interface ModelProviderGroup {
  id: string;
  name: string;
  models: readonly ModelOption[];
}

export interface ModelSelection {
  providerId: string;
  modelId: string;
}

export interface ModelControlLabels {
  menu: string;
  loading: string;
  unavailable: string;
  select: string;
  empty: string;
  retry: string;
}

export type SettingsSectionId =
  | "general"
  | "models"
  | "skills"
  | "memory"
  | "connectors"
  | "rules"
  | "storage"
  | "team"
  // Administration (RFC octos#3456): present only for a server administrator.
  | "setup"
  | "users"
  | "audit"
  | "metrics"
  | "doctor"
  | "operator-tasks";

export interface SettingsLabels {
  title: string;
  navigation: string;
  general: string;
  models: string;
  skills: string;
  memory: string;
  connectors: string;
  rules: string;
  storage: string;
  team: string;
  setup: string;
  users: string;
  audit: string;
  metrics: string;
  doctor: string;
  "operator-tasks": string;
  close: string;
}

export interface SettingsSlots {
  general: ReactNode;
  models?: ReactNode;
  skills?: ReactNode;
  memory?: ReactNode;
  connectors?: ReactNode;
  rules?: ReactNode;
  storage?: ReactNode;
  team?: ReactNode;
  setup?: ReactNode;
  users?: ReactNode;
  audit?: ReactNode;
  metrics?: ReactNode;
  doctor?: ReactNode;
  "operator-tasks"?: ReactNode;
}
