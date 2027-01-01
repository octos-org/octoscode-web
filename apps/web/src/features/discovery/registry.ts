import { validConnectorUrl } from "../connectors/connector-url.ts";
import { isRecord } from "../../shared/guards.ts";

const HUB = "https://raw.githubusercontent.com/octos-org/octos-hub/main/";

export type DiscoveryTarget =
  | { kind: "skill"; repo: string; name: string; commit: string }
  | { kind: "connector"; name: string; url: string }
  | { kind: "stdio"; name: string; entryId: string }
  | { kind: "team"; template: string };

export interface DiscoveryEntry {
  kind: "skill" | "connector" | "team";
  name: string;
  description: string;
  repo: string;
  commit: string;
  reviewedAt: string;
  permissions: string | null;
  summary: string | null;
  skills: string[];
  target: DiscoveryTarget;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readEntries(rows: unknown): DiscoveryEntry[] {
  if (!Array.isArray(rows)) throw new Error("Invalid registry");
  const entries: DiscoveryEntry[] = [];
  for (const row of rows) {
    if (!isRecord(row)) continue;
    const name = text(row.name);
    const repo = text(row.repo);
    const commit = text(row.source_commit);
    const reviewedAt = text(row.reviewed_at);
    const description = text(row.description);
    if (
      !name ||
      !repo ||
      !description ||
      !/^[0-9a-f]{40}$/.test(commit) ||
      !/^\d{4}-\d{2}-\d{2}/.test(reviewedAt) ||
      !Number.isFinite(Date.parse(reviewedAt))
    )
      continue;
    const kind = row.kind ?? "skill";
    const permissions = text(row.permissions) || null;
    const summary = text(row.review_summary) || null;
    let target: DiscoveryTarget;
    if (kind === "skill") {
      target = { kind, name, repo, commit };
    } else {
      if (!permissions || !summary) continue;
      if (kind === "connector" && row.transport === "http") {
        const url = text(row.url);
        if (!validConnectorUrl(url)) continue;
        target = { kind, name, url };
      } else if (
        kind === "connector" &&
        row.transport === "stdio" &&
        text(row.entry_id)
      ) {
        target = { kind: "stdio", name, entryId: text(row.entry_id) };
      } else if (kind === "team" && text(row.template)) {
        target = { kind, template: text(row.template) };
      } else continue;
    }
    const skills = Array.isArray(row.skills)
      ? row.skills.map((item) => text(item)).filter((item) => item.length > 0)
      : [];
    entries.push({
      kind,
      name,
      repo,
      commit,
      reviewedAt,
      description,
      permissions,
      summary,
      skills,
      target,
    });
  }
  return entries;
}

export async function loadDiscovery(signal: AbortSignal) {
  const source = document
    .querySelector<HTMLMetaElement>('meta[name="octos-discovery-registry"]')
    ?.content.trim();
  const options = {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
    cache: "no-store",
  } as const;
  let response = await fetch(source || HUB + "discovery.json", options);
  // Older Hub revisions have only the skill package registry.
  if (!source && response.status === 404)
    response = await fetch(HUB + "registry.json", options);
  if (!response.ok) throw new Error(String(response.status));
  return readEntries(await response.json());
}
