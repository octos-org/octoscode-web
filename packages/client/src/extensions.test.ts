import { describe, expect, it } from "vitest";
import { httpResponses } from "../tests/fixtures/http.ts";
import {
  createExtensionCommands,
  ExtensionApiError,
  type ExtensionStatusView,
} from "./extensions.ts";

const endpoint = "ws://127.0.0.1:4173/api/ui-protocol/ws";

const officeExt: ExtensionStatusView = {
  name: "office",
  package: "octos-office",
  binary: "octos-office",
  repo: "https://github.com/octos-org/octos-office",
  rev: "d98ce18f7d51320b15c0c2b69284a998c20f835a",
  description:
    "GridCraft XLSX, WordCraft DOCX, PdfCraft PDF, DeckCraft PPTX & DesignCraft Editorial (CLI + MCP)",
  register_mcp: true,
  has_skill: true,
  skills: [
    "pptx",
    "designcraft-editorial",
    "gridcraft",
    "wordcraft",
    "pdfcraft",
  ],
  binary_state: "installed",
  mcp_state: "registered",
  skill_state: "installed",
  installed: true,
  job: null,
};

describe("createExtensionCommands", () => {
  it("authenticates list, install, and remove requests and preserves HTTP error status", async () => {
    const installingExt: ExtensionStatusView = {
      ...officeExt,
      job: {
        action: "install",
        phase: "building",
        running: true,
        started_at: 1700000000,
        finished_at: null,
        error: null,
        log_tail: ["cargo install octos-office ..."],
      },
    };
    const removedExt: ExtensionStatusView = {
      ...officeExt,
      binary_state: "none",
      mcp_state: "none",
      skill_state: "none",
      installed: false,
      job: {
        action: "remove",
        phase: "succeeded",
        running: false,
        started_at: 1700000010,
        finished_at: 1700000011,
        error: null,
        log_tail: ["MCP: unregistered `office`"],
      },
    };

    const { fetch, requests } = httpResponses(
      Response.json({ can_manage: true, extensions: [officeExt] }),
      Response.json({ extension: installingExt }, { status: 202 }),
      Response.json({ extension: removedExt }),
      Response.json(
        { error: "only administrators can install official extensions" },
        { status: 403 },
      ),
    );

    const api = createExtensionCommands({
      endpoint,
      token: "ext-secret",
      fetch,
    });

    const list = await api.list();
    expect(list.can_manage).toBe(true);
    expect(list.extensions).toEqual([officeExt]);

    const started = await api.install("office");
    expect(started.job?.running).toBe(true);
    expect(started.job?.phase).toBe("building");

    const removed = await api.remove("office");
    expect(removed.installed).toBe(false);

    const base = "http://127.0.0.1:4173/api/extensions";
    for (const req of requests) {
      expect(req.headers.get("Authorization")).toBe("Bearer ext-secret");
    }
    expect(requests.map((r) => [r.method, r.url])).toEqual([
      ["GET", base],
      ["POST", `${base}/office/install`],
      ["POST", `${base}/office/remove`],
    ]);

    const forbidden = createExtensionCommands({ endpoint, fetch });
    await expect(forbidden.install("voice")).rejects.toMatchObject({
      name: "ExtensionApiError",
      status: 403,
      message: "only administrators can install official extensions",
    } satisfies Partial<ExtensionApiError>);
  });
});
