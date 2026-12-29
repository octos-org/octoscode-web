import { describe, expect, it, vi } from "vitest";
import {
  catalogFromNext,
  configFromNext,
  probeParams,
  readNextProfileModels,
  savedRoute,
  sessionModelsFromNext,
} from "./next-llm.ts";
import {
  createNotebookCommands,
  NOTEBOOK_METHODS,
  NOTEBOOK_UI_FEATURE,
  parseCitationList,
  parseNotebookChunkHit,
  parseNotebookNoteRecord,
  parseNotebookSourceRecord,
  supportsNotebook,
} from "./notebook.ts";

describe("OASP provider route projection", () => {
  it("distinguishes routes that advertise the same model before a session opens", () => {
    const profile = {
      default_model: "DeepSeek-V4.1-Flash",
      routes: ["West", "East"].map((label) => ({
        id: label.toLowerCase(),
        provider: "oasp",
        label,
        models: ["DeepSeek-V4.1-Flash"],
        is_default: label === "East",
      })),
    };
    const menu = sessionModelsFromNext(profile, "");
    expect(
      menu?.models.map(({ route_label, selected }) => [route_label, selected]),
    ).toEqual([
      ["East", true],
      ["West", false],
    ]);
    const config = configFromNext(profile, "");
    expect(config?.primary?.route.route_id).toBe("east");
    expect(config?.fallbacks[0]?.selected).toBe(false);
    const baseUrl = "ws://127.0.0.1:8000/v1/oasp/ws";
    const saved = readNextProfileModels({
      ...profile,
      routes: profile.routes.map((route) => ({ ...route, base_url: baseUrl })),
    });
    const endpoint = { provider: "oasp", baseUrl };
    expect(savedRoute(saved, "oasp", { ...endpoint, label: "East" })?.id).toBe(
      "east",
    );
    expect(
      savedRoute(saved, "oasp", { ...endpoint, label: "North" }),
    ).toBeNull();
  });

  it("projects keyless OASP catalog entries and preserves ws:// endpoints", () => {
    const catalog = catalogFromNext({
      providers: [
        {
          provider: "oasp",
          display_name: "OASP",
          default_base_url: "ws://127.0.0.1:8000/v1/oasp/ws",
          default_models: [],
          supports_effort: true,
        },
      ],
    });
    expect(catalog?.families[0]?.id).toBe("oasp");
    expect(catalog?.families[0]?.env).toBe("");
    expect(catalog?.families[0]?.default_base_url).toBe(
      "ws://127.0.0.1:8000/v1/oasp/ws",
    );

    const cfg = configFromNext(
      {
        routes: [
          {
            id: "route_oasp_1",
            provider: "oasp",
            label: "Local OASP",
            base_url: "ws://127.0.0.1:8000/v1/oasp/ws",
            has_api_key: false,
            models: ["qwen4-local"],
            is_default: true,
          },
        ],
        default_model: "qwen4-local",
      },
      "local",
    );
    expect(cfg?.primary?.family_id).toBe("oasp");
    expect(cfg?.primary?.route.api_type).toBe("oasp");
    expect(cfg?.primary?.route.base_url).toBe("ws://127.0.0.1:8000/v1/oasp/ws");

    const probe = probeParams(
      {
        profile_id: "local",
        selection: {
          family_id: "oasp",
          model_id: "qwen4-local",
          route: {
            route_id: "route_oasp_1",
            base_url: "ws://127.0.0.1:8000/v1/oasp/ws",
            api_key_env: "",
            api_type: "oasp",
          },
        },
      },
      null,
    );
    expect(probe.provider).toBe("oasp");
    expect(probe.base_url).toBe("ws://127.0.0.1:8000/v1/oasp/ws");
  });
});

describe("notebook client protocol decoders & commands", () => {
  it("gates notebook support on notebook.v1 feature", () => {
    expect(supportsNotebook(undefined)).toBe(false);
    expect(
      supportsNotebook({
        version: { protocol: "octos-ui/v2", schema_version: 2, jsonrpc: "2.0" },
        capabilities_schema_version: 2,
        supported_methods: [],
        supported_notifications: [],
        supported_features: ["goals.v1"],
      }),
    ).toBe(false);
    expect(
      supportsNotebook({
        version: { protocol: "octos-ui/v2", schema_version: 2, jsonrpc: "2.0" },
        capabilities_schema_version: 2,
        supported_methods: [],
        supported_notifications: [],
        supported_features: [NOTEBOOK_UI_FEATURE],
      }),
    ).toBe(true);
  });

  it("parses citations and filters malformed items cleanly", () => {
    const list = parseCitationList([
      {
        index: 1,
        source_id: "src_1",
        source_title: "Q3-Board.pdf",
        chunk_id: "chk_1",
        page: 2,
        line_start: 1,
        line_end: 4,
        quote: "ARR reached $48.5M.",
      },
      { index: 0, source_id: "bad" },
      null,
    ]);
    expect(list).toEqual([
      {
        index: 1,
        source_id: "src_1",
        source_title: "Q3-Board.pdf",
        chunk_id: "chk_1",
        page: 2,
        line_start: 1,
        line_end: 4,
        quote: "ARR reached $48.5M.",
      },
    ]);
  });

  it("parses source records, chunk hits, and notes and issues session-scoped RPCs", async () => {
    const sampleSource = {
      id: "src_1",
      session_id: "ses_1",
      title: "Q3-Board.pdf",
      kind: "upload",
      status: "ready",
      selected: true,
      file_handle: "up/abc/Q3-Board.pdf",
      page_count: 3,
      chunk_count: 3,
      word_count: 120,
      created_at: "2026-12-25T00:00:00Z",
      updated_at: "2026-12-25T00:00:00Z",
    };
    const sampleHit = {
      chunk_id: "chk_2",
      source_id: "src_1",
      source_title: "Q3-Board.pdf",
      chunk_index: 1,
      page: 2,
      text: "ARR reached $48.5M.",
      snippet: "ARR reached $48.5M.",
      score: 1.4,
    };
    const sampleNote = {
      id: "note_1",
      session_id: "ses_1",
      title: "Takeaway",
      content_markdown: "ARR reached $48.5M [1].",
      citations: [],
      promoted_source_id: "src_2",
      created_at: "2026-12-25T00:00:00Z",
      updated_at: "2026-12-25T00:00:00Z",
    };

    expect(parseNotebookSourceRecord(sampleSource)?.page_count).toBe(3);
    expect(parseNotebookChunkHit(sampleHit)?.page).toBe(2);
    expect(parseNotebookNoteRecord(sampleNote)?.promoted_source_id).toBe(
      "src_2",
    );

    const request = vi.fn(async (method: string) => {
      switch (method) {
        case NOTEBOOK_METHODS.SOURCE_LIST:
          return { session_id: "ses_1", sources: [sampleSource] };
        case NOTEBOOK_METHODS.SOURCE_SEARCH:
          return { session_id: "ses_1", query: "ARR", hits: [sampleHit] };
        case NOTEBOOK_METHODS.SOURCE_CHUNKS:
          return {
            session_id: "ses_1",
            source_id: "src_1",
            source_title: "Q3-Board.pdf",
            total_chunks: 3,
            highlight_chunk_id: "chk_2",
            chunks: [sampleHit],
          };
        case NOTEBOOK_METHODS.NOTE_PROMOTE_TO_SOURCE:
          return { note: sampleNote, source: sampleSource };
        default:
          return { ok: true };
      }
    });
    const commands = createNotebookCommands({ request }, "ses_1");
    expect((await commands.listSources()).length).toBe(1);
    expect(await commands.searchSources("ARR", { sourceIds: [] })).toEqual([]);
    expect(request).toHaveBeenCalledTimes(1);
    expect((await commands.searchSources("ARR", { limit: 5 }))[0]?.page).toBe(
      2,
    );
    const chunkWin = await commands.readSourceChunks({
      aroundChunkId: "chk_2",
      window: 1,
    });
    expect(chunkWin.total_chunks).toBe(3);
    expect(chunkWin.highlight_chunk_id).toBe("chk_2");
    expect(chunkWin.chunks[0]?.chunk_id).toBe("chk_2");
    const promoted = await commands.promoteNote("note_1");
    expect(promoted.note.id).toBe("note_1");
    expect(promoted.source.id).toBe("src_1");
    expect(request).toHaveBeenCalledWith(NOTEBOOK_METHODS.SOURCE_LIST, {
      session_id: "ses_1",
    });
  });
});
