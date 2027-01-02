/** Core profile combinations used by the slim adapter and the Web permission selector. */
export const readOnly = { mode: "read_only", network: "deny" } as const;
export const write = { mode: "workspace_write", network: "deny" } as const;
export const full = { mode: "danger_full_access", network: "allow" } as const;
export const offline = { ...full, network: "deny" } as const;
export const onlineWrite = { ...write, network: "allow" } as const;
export const profiles = [readOnly, write, full];
