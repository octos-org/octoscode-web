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
    expect(
      coreProtocolCompatibilityError({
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
    expect(
      parsePermissionProfileListResult(fixture.permission_profile_list.result),
    ).toEqual(fixture.permission_profile_list.result);
    expect(
      parsePermissionProfileSetResult(fixture.permission_profile_set.result),
    ).toEqual(fixture.permission_profile_set.result);
  });

  it("decodes diff previews without narrowing forward-compatible labels", () => {
    expect(parseDiffPreviewGetResult(fixture.diff_preview_get.result)).toEqual(
      fixture.diff_preview_get.result,
    );
    expect(
      parseDiffPreviewGetResult({
        ...fixture.diff_preview_get.result,
        status: "requires_refresh",
        source: "future_cache",
        preview: {
          ...fixture.diff_preview_get.result.preview,
          files: [
            {
              path: "future.ts",
              status: "copied",
              hunks: [
                {
                  header: "@@ metadata @@",
                  lines: [{ kind: "metadata", content: "mode change" }],
                },
              ],
            },
          ],
        },
      }),
    ).toMatchObject({
      status: "requires_refresh",
      source: "future_cache",
      preview: { files: [{ status: "copied" }] },
    });
  });

  it("fails closed on unknown permissions and malformed preview ids", () => {
    expect(isPreviewId("00000000-0000-0000-0000-000000000000")).toBe(true);
    expect(
      parsePermissionProfileListResult({
        ...fixture.permission_profile_list.result,
        current: { mode: "god_mode", network: "allow" },
      }),
    ).toBeNull();
    expect(
      parseDiffPreviewGetResult({
        ...fixture.diff_preview_get.result,
        preview: {
          ...fixture.diff_preview_get.result.preview,
          preview_id: "not-a-preview-id",
        },
      }),
    ).toBeNull();
  });
});
