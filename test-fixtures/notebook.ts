/** Wire records shared by the Notebook decoder, citation UI and Studio. */
const metadata = {
  session_id: "ses_1",
  created_at: "2026-12-25T00:00:00Z",
  updated_at: "2026-12-25T00:00:00Z",
};
const ready = { ...metadata, status: "ready" as const, selected: true };
export const board = {
  ...ready,
  id: "src_1",
  title: "Q3-Board-Pack.pdf",
  kind: "upload" as const,
  file_handle: "up/abc/Q3-Board-Pack.pdf",
  sensitivity_label: "Confidential",
  page_count: 3,
  chunk_count: 3,
  word_count: 120,
};
const policy = {
  ...ready,
  id: "src_2",
  title: "Security-Policy.md",
  kind: "workspace_file" as const,
  sensitivity_label: "Internal",
  chunk_count: 4,
  word_count: 600,
};
export const sources = [board, policy];
export const citation = {
  index: 1,
  source_id: board.id,
  source_title: board.title,
  chunk_id: "chk_1",
  page: 2,
  quote: "Enterprise ARR reached $48.5M in Q3 2026.",
};
export const citations = [
  citation,
  {
    index: 2,
    source_id: policy.id,
    source_title: policy.title,
    chunk_id: "chk_2",
    line_start: 12,
    line_end: 18,
    quote: "All confidential sources must remain on local OASP inference.",
  },
];
export const hit = {
  chunk_id: "chk_2",
  source_id: board.id,
  source_title: board.title,
  chunk_index: 1,
  page: 2,
  text: citation.quote,
  snippet: citation.quote,
  score: 1.4,
};
export const note = {
  ...metadata,
  id: "note_1",
  title: "Takeaway",
  content_markdown: "ARR reached $48.5M [1].",
  citations: [],
  promoted_source_id: policy.id,
};

export function sourcePage() {
  const { session_id } = board;
  const window = {
    session_id,
    source_id: board.id,
    source_title: board.title,
    total_chunks: 3,
    highlight_chunk_id: hit.chunk_id,
    chunks: [hit],
  };
  return {
    window,
    list: { session_id, sources: [board] },
    results: { session_id, query: "ARR", hits: [hit] },
    promotion: { note, source: board },
  };
}
