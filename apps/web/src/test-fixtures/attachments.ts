import { vi } from "vitest";
import { type TurnMedia } from "@octos-org/octospace-client/media";
import {
  AttachmentDraftStore,
  type AttachmentScope,
  type AttachmentUploadCommands,
} from "../features/media/attachment-drafts.ts";

export const scope: AttachmentScope = {
  authorityKey: "auth-1/runtime-1",
  sessionId: "A",
  profileId: "p1",
};
export const file = (name = "image.png", type = "image/png") =>
  new File(["synthetic image bytes"], name, { type });
export function uploaded(
  image: File,
  profile = "p1",
  marker = "uploaded",
): TurnMedia {
  return {
    path: `up/${btoa(`${profile}/${marker}`).replace(/=/g, "")}/${image.name}`,
    mime: image.type,
    size_bytes: image.size,
  };
}
export function attachments(
  options: {
    scope?: AttachmentScope;
    upload?: AttachmentUploadCommands["upload"];
  } = {},
) {
  let current = true;
  const owner = options.scope ?? scope;
  const upload = vi.fn(
    options.upload ?? (async (image: File) => uploaded(image, owner.profileId)),
  );
  const commands = vi.fn(async () => ({ upload }));
  const store = new AttachmentDraftStore({
    scope: owner,
    uploadAvailable: true,
    commands,
    isCurrent: () => current,
  });
  return {
    store,
    upload,
    commands,
    retire: () => {
      current = false;
    },
  };
}
