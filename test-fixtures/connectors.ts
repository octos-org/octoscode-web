// Captured from a startup-pinned profile on Core 4748d11b.
export const connector = {
  id: "mcp-c1023b4b",
  name: "Fixture",
  transport: "http",
  enabled: true,
  url: "https://fixture.invalid/mcp",
  oauth: false,
};
export const created = {
  status: null,
  runtime: {
    runtime_disposition: "restart_required",
    restart_required: true,
    config_revision: "2026-11-04T10:05:54.140841525+00:00",
    effective_from: "next_turn",
  },
  connector: {
    ...connector,
    allowlist_entry_id: null,
    scopes: [],
    concurrency_class: null,
  },
  created: true,
};

// Captured from Core 4748d11b with a local OAuth server.
export const started = {
  flow_id: "c2a39f29-c3e7-4457-81ad-87778309ac24",
  authorization_url:
    "https://mcp.example.test/authorize?response_type=code&client_id=c&state=s&code_challenge=x&code_challenge_method=S256&redirect_uri=http%3A%2F%2F127.0.0.1%3A4449%2Foauth%2Fmcp%2Fcallback",
  redirect_uri: "http://127.0.0.1:4449/oauth/mcp/callback",
  completion: "web_origin",
  expires_at: "2026-11-04T13:09:19.275947497+00:00",
  token_storage: "keyring",
};

export const id = "mcp-1";
export const linked = {
  status: { id },
  runtime: {
    runtime_disposition: "reloaded",
    restart_required: false,
    effective_from: "next_turn",
  },
  connector: {
    id,
    name: "Docs",
    transport: "http",
    enabled: true,
    oauth: true,
  },
  token_storage: "keyring",
};
export const completed = { ...linked, completed: true, revoked: false };
export const revoked = { ...linked, completed: false, revoked: true };
