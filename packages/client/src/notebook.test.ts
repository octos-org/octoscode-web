import { oaspRoutes, selection } from "../tests/fixtures/routes.ts";
import { expect, it, vi } from "vitest";
import * as llm from "./next-llm.ts";
import * as notebook from "./notebook.ts";
import { makeCaps } from "../tests/fixtures/caps.ts";
import {
  board,
  citation,
  hit,
  note,
  sourcePage,
} from "../../../test-fixtures/notebook.ts";

it("disambiguates keyless OASP routes advertising the same model and WebSocket URL", () => {
  const { profile, family, base_url, provider } = oaspRoutes();
  const menu = llm.sessionModelsFromNext(profile, "");
  expect(menu?.models).toMatchObject([
    { route_label: "East", selected: true },
    { route_label: "West", selected: false },
  ]);
  const saved = llm.readNextProfileModels(profile);
  const find = (label: string) =>
    llm.savedRoute(saved, provider, { provider, label, baseUrl: base_url });
  expect(find("East")?.id).toBe("east");
  expect(find("North")).toBeNull();
  const catalog = llm.catalogFromNext({ providers: [family] });
  expect(catalog?.families[0]).toMatchObject({
    id: provider,
    env: "",
    default_base_url: base_url,
  });
  const config = llm.configFromNext(profile, "local")!;
  expect(config.fallbacks[0]?.selected).toBe(false);
  const primary = config.primary!;
  expect(primary).toMatchObject({
    family_id: provider,
    has_api_key: false,
    route: { route_id: "east", api_type: provider, base_url },
  });
  const probe = {
    profile_id: "local",
    selection: selection(
      provider,
      primary.model_id,
      "east",
      "",
      base_url,
      provider,
    ),
  };
  expect(llm.probeParams(probe, null)).toMatchObject({ provider, base_url });
});

it("requires notebook.v1 and filters invalid citations without losing page or line ranges", () => {
  const supports = (feature: string) =>
    notebook.supportsNotebook(makeCaps({ features: [feature] }));
  expect(notebook.supportsNotebook(undefined)).toBe(false);
  expect(supports("goals.v1")).toBe(false);
  expect(supports("notebook.v1")).toBe(true);
  const item = { ...citation, line_start: 1, line_end: 4 };
  expect(
    notebook.parseCitationList([item, { index: 0, source_id: "bad" }, null]),
  ).toEqual([item]);
});

it("decodes session-scoped sources, search hits, chunk windows and promoted notes", async () => {
  const session_id = board.session_id;
  const { window, list, results, promotion } = sourcePage();
  const request = vi
    .fn()
    .mockResolvedValueOnce(list)
    .mockResolvedValueOnce(results)
    .mockResolvedValueOnce(window)
    .mockResolvedValueOnce(promotion);
  const commands = notebook.createNotebookCommands({ request }, session_id);
  expect(await commands.listSources()).toMatchObject([{ page_count: 3 }]);
  expect(await commands.searchSources("ARR", { sourceIds: [] })).toEqual([]);
  expect(request).toHaveBeenCalledTimes(1);
  expect(await commands.searchSources("ARR", { limit: 5 })).toMatchObject([
    { page: 2 },
  ]);
  const chunks = await commands.readSourceChunks({
    aroundChunkId: hit.chunk_id,
    window: 1,
  });
  expect(chunks).toMatchObject(window);
  expect(await commands.promoteNote(note.id)).toMatchObject({
    note: { id: note.id, promoted_source_id: "src_2" },
    source: { id: board.id },
  });
  const { SOURCE_LIST, SOURCE_SEARCH, SOURCE_CHUNKS, NOTE_PROMOTE_TO_SOURCE } =
    notebook.NOTEBOOK_METHODS;
  expect(request.mock.calls.map(([method]) => method)).toEqual([
    SOURCE_LIST,
    SOURCE_SEARCH,
    SOURCE_CHUNKS,
    NOTE_PROMOTE_TO_SOURCE,
  ]);
  expect(request.mock.calls[0]?.[1]).toEqual({ session_id });
});
