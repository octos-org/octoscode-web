import { describe, expect, it } from "vitest";
import fixture from "./fixtures/ui-protocol-v1.json";
import {
  coreProtocolCompatibilityError,
  CORE_UI_PROTOCOL,
  isPreviewId,
  parseDiffPreviewGetResult,
  parsePermissionProfileListResult,
  parsePermissionProfileSetResult,
  SUPPORTED_OCTOS_CONTRACT,
} from "../src/index.ts";
const diff = fixture.diff_preview_get.result;
const permissions = fixture.permission_profile_list.result;
const update = fixture.permission_profile_set.result;
describe("authoritative coding contract fixtures", () => {
  it("pins each fixture to an exact octos core contract blob", () => {
    const { protocol: _protocol, ...contractSource } = SUPPORTED_OCTOS_CONTRACT;
    expect(fixture.source).toEqual(contractSource);
    const caps = fixture.config_capabilities_list.result.capabilities;
    expect(caps.version).toEqual({
      protocol: CORE_UI_PROTOCOL.protocol,
      schema_version: CORE_UI_PROTOCOL.schema_version,
      jsonrpc: CORE_UI_PROTOCOL.jsonrpc,
    });
    expect(caps.capabilities_schema_version).toBe(
      CORE_UI_PROTOCOL.capabilities_schema_version,
    );
    expect(coreProtocolCompatibilityError(caps)).toBeNull();
    const protocolError = (protocol: string) =>
      coreProtocolCompatibilityError({
        ...caps,
        version: { ...caps.version, protocol },
      });
    expect(protocolError("future-ui/v9")).toContain("future-ui/v9");
    const incompatible = { ...caps, capabilities_schema_version: 3 };
    expect(coreProtocolCompatibilityError(incompatible)).toContain(
      "outside 1..2",
    );

    const hostile = protocolError(
      `future\n${"x".repeat(500)}do-not-render-this-tail`,
    );
    expect(hostile).toContain("future\\n");
    expect(hostile).not.toContain("do-not-render-this-tail");
    expect(hostile?.length).toBeLessThan(180);
  });

  it("decodes permission list and mutation results", () => {
    expect(parsePermissionProfileListResult(permissions)).toEqual(permissions);
    expect(parsePermissionProfileSetResult(update)).toEqual(update);
  });

  it("decodes diff previews without narrowing forward-compatible labels", () => {
    expect(parseDiffPreviewGetResult(diff)).toEqual(diff);
    const future = structuredClone(diff);
    future.status = "requires_refresh";
    future.source = "future_cache";
    const file = future.preview.files[0]!;
    file.status = "copied";
    file.hunks[0]!.lines[0]!.kind = "metadata";
    expect(parseDiffPreviewGetResult(future)).toEqual(future);
  });

  it("fails closed on unknown permissions and malformed preview ids", () => {
    expect(isPreviewId("00000000-0000-0000-0000-000000000000")).toBe(true);
    const unknownPermissions = structuredClone(permissions);
    unknownPermissions.current = { mode: "god_mode", network: "allow" };
    expect(parsePermissionProfileListResult(unknownPermissions)).toBeNull();
    const malformed = structuredClone(diff);
    malformed.preview.preview_id = "not-a-preview-id";
    expect(parseDiffPreviewGetResult(malformed)).toBeNull();
  });
});
