import type { WorkMode } from "@octos-org/octoscode-client/protocol";
import { createContext } from "react";

/** A file preview shares the renderer but must copy the original source. */
export const ReplyCodeMode = createContext<WorkMode | null>(null);
