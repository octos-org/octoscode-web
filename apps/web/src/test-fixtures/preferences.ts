import { MemoryStorage } from "./memory-storage.ts";
import type { MyTemplate } from "../features/templates/my-templates.ts";
import type { ConnectionDraft } from "../features/connection/ConnectionPanel.tsx";

export class QuotaLimitedStorage extends MemoryStorage {
  override setItem(key: string, value: string) {
    if (key.includes("dsw-theme")) throw new Error("quota");
    super.setItem(key, value);
  }
}

export const defaults: ConnectionDraft = {
  endpoint: "http://127.0.0.1:50080",
  token: "",
  sessionId: "coding:local:main",
  profileId: "",
  cwd: "",
};

export const signedIn = {
  endpoint: "https://octos.example",
  token: "secret",
  sessionId: "web-session",
  profileId: "coding",
  cwd: "/srv/work/octoscode-web",
};

export const account = {
  endpoint: defaults.endpoint,
  principal: "secret-alice",
};
export const weekly = {
  id: "t1",
  name: "Weekly",
  prompt: "Sum",
  materials: "",
  access: "read",
  network: "none",
  mode: "code",
  createdAt: 1,
} satisfies MyTemplate;
