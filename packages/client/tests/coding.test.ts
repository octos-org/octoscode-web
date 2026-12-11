import { describe, expect, it } from "vitest";
import fixture from "./fixtures/ui-protocol-v1.json";
import * as c from "../src/index.ts";
const diff = fixture.diff_preview_get.result;
const permissions = fixture.permission_profile_list.result;
const update = fixture.permission_profile_set.result;
describe("authoritative coding contract fixtures", () => {
  it("pins each fixture to an exact octos core contract blob", () => {
    const { protocol: _protocol, ...contractSource } =
      c.SUPPORTED_OCTOS_CONTRACT;
    expect(fixture.source).toEqual(contractSource);
    const caps = fixture.config_capabilities_list.result.capabilities;
    expect(caps.version).toEqual({
      protocol: c.CORE_UI_PROTOCOL.protocol,
      schema_version: c.CORE_UI_PROTOCOL.schema_version,
      jsonrpc: c.CORE_UI_PROTOCOL.jsonrpc,
    });
    expect(caps.capabilities_schema_version).toBe(
      c.CORE_UI_PROTOCOL.capabilities_schema_version,
    );
    expect(c.coreProtocolCompatibilityError(caps)).toBeNull();
    const protocolError = (protocol: string) =>
      c.coreProtocolCompatibilityError({
        ...caps,
        version: { ...caps.version, protocol },
      });
    expect(protocolError("future-ui/v9")).toContain("future-ui/v9");
    expect(
      c.coreProtocolCompatibilityError({
        ...caps,
        capabilities_schema_version: 3,
      }),
    ).toContain("outside 1..2");

    const hostile = protocolError(
      `future\n${"x".repeat(500)}do-not-render-this-tail`,
    );
    expect(hostile).toContain("future\\n");
    expect(hostile).not.toContain("do-not-render-this-tail");
    expect(hostile?.length).toBeLessThan(180);
  });

  it("decodes permission list and mutation results", () => {
    expect(c.parsePermissionProfileListResult(permissions)).toEqual(
      permissions,
    );
    expect(c.parsePermissionProfileSetResult(update)).toEqual(update);
  });

  it("decodes diff previews without narrowing forward-compatible labels", () => {
    expect(c.parseDiffPreviewGetResult(diff)).toEqual(diff);
    const future = structuredClone(diff);
    future.status = "requires_refresh";
    future.source = "future_cache";
    future.preview.files[0]!.status = "copied";
    future.preview.files[0]!.hunks[0]!.lines[0]!.kind = "metadata";
    expect(c.parseDiffPreviewGetResult(future)).toEqual(future);
  });

  it("fails closed on unknown permissions and malformed preview ids", () => {
    expect(c.isPreviewId("00000000-0000-0000-0000-000000000000")).toBe(true);
    const unknownPermissions = structuredClone(permissions);
    unknownPermissions.current = { mode: "god_mode", network: "allow" };
    expect(c.parsePermissionProfileListResult(unknownPermissions)).toBeNull();
    const malformed = structuredClone(diff);
    malformed.preview.preview_id = "not-a-preview-id";
    expect(c.parseDiffPreviewGetResult(malformed)).toBeNull();
  });
});
