import { describe, expect, it } from "vitest";
import {
  MAX_UPLOAD_BYTES,
  type TurnMedia,
} from "@octos-org/octoscode-client/media";
import { MAX_IMAGE_BYTES } from "./attachment-drafts.ts";
import {
  attachments,
  file,
  uploaded,
  scope,
} from "../../test-fixtures/attachments.ts";

describe("per-Session attachment drafts", () => {
  it("consumes attachments only after successful local queue admission", async () => {
    const { store, upload, retire } = attachments();
    store.selectFiles([file()]);
    await store.uploadSelected();
    expect(store.submitTurn(scope, () => false)).toBe(false);
    expect(store.getSnapshot().entries).toHaveLength(1);
    let attached: TurnMedia[] = [];
    expect(
      store.submitTurn(scope, (media) => {
        attached = media;
        return true;
      }),
    ).toBe(true);
    expect(attached).toHaveLength(1);
    expect(store.getSnapshot().entries).toHaveLength(0);
    expect(attached[0]!.mime).toBe("image/png");
    store.selectFiles([file("new-draft.png")]);
    expect(store.restoreUploaded(attached)).toBe(false);
    expect(store.getSnapshot().entries[0]?.name).toBe("new-draft.png");
    store.remove(store.getSnapshot().entries[0]!.id);
    expect(store.restoreUploaded(attached)).toBe(true);
    expect(store.getSnapshot().entries[0]).toMatchObject({
      name: "image.png",
      status: "ready",
    });
    expect(store.takeForTurn(scope)).toEqual(attached);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(() =>
      store.restoreUploaded([uploaded(file(), "other-profile")]),
    ).toThrow("Profile");
    retire();
    expect(() => store.restoreUploaded(attached)).toThrow("authority");
  });

  it("rejects wrong-profile, arbitrary-path and mismatched-size receipts without exposing errors", async () => {
    const image = file();
    for (const result of [
      uploaded(image, "p2"),
      { ...uploaded(image), path: "/private/arbitrary.png" },
      { ...uploaded(image), size_bytes: 999 },
    ]) {
      const { store } = attachments({ upload: async () => result });
      store.selectFiles([image]);
      await store.uploadSelected();
      expect(store.getSnapshot().entries[0]!.status).toBe("error");
      expect(() => store.takeForTurn(scope)).toThrow("every selected");
    }
    const { store } = attachments({
      upload: async () => {
        throw new Error("private-path synthetic-secret");
      },
    });
    store.selectFiles([image]);
    await store.uploadSelected();
    expect(JSON.stringify(store.getSnapshot())).not.toContain(
      "synthetic-secret",
    );
    expect(JSON.stringify(store.getSnapshot())).not.toContain("private-path");
  });

  it("retries only the chosen attachment after a mixed batch", async () => {
    let connected = false;
    const { store, upload } = attachments({
      upload: async (image) => {
        if (!connected && image.name !== "ready.png")
          throw new Error("offline");
        return uploaded(image, scope.profileId);
      },
    });
    store.selectFiles(
      ["ready.png", "first.png", "second.png"].map((name) => file(name)),
    );
    await store.uploadSelected();
    connected = true;
    const first = store.getSnapshot().entries[1]!;
    await store.uploadSelected(first.id);
    expect(upload).toHaveBeenCalledTimes(4);
    expect(store.getSnapshot().entries.map((item) => item.status)).toEqual([
      "ready",
      "ready",
      "error",
    ]);
  });

  it("refuses files over the upload size caps before they become drafts", () => {
    const { store } = attachments();
    const sized = (name: string, type: string, bytes: number) =>
      new File([new Uint8Array(bytes)], name, { type });
    expect(
      store.selectFiles([
        sized("photo.png", "image/png", MAX_IMAGE_BYTES + 1),
        sized("report.pdf", "application/pdf", MAX_UPLOAD_BYTES + 1),
        sized("edge.png", "image/png", MAX_IMAGE_BYTES),
      ]),
    ).toEqual([
      { name: "photo.png", reason: "too-large", bytes: MAX_IMAGE_BYTES + 1 },
      { name: "report.pdf", reason: "too-large", bytes: MAX_UPLOAD_BYTES + 1 },
    ]);
    expect(store.getSnapshot().entries.map((entry) => entry.name)).toEqual([
      "edge.png",
    ]);
  });
});
