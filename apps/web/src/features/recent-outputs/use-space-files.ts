import { useEffect, useRef, useState } from "react";
import type {
  OctosUiClient,
  UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import { recentOutputsSignature } from "./recent-outputs-cache.ts";
import type { RecentOutputSession } from "./recent-outputs-model.ts";
import { spacePages, type SpacePage } from "./space-files.ts";

export function useSpaceFiles(
  client: OctosUiClient,
  capabilities: UiProtocolCapabilities,
  sessions: readonly RecentOutputSession[],
  profileId: string,
) {
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<SpacePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const signature = recentOutputsSignature(sessions);
  const next = useRef<(() => void) | null>(null);
  const current = useRef(sessions);
  current.current = sessions;
  useEffect(() => {
    const controller = new AbortController();
    const pages = spacePages(
      client,
      capabilities,
      current.current,
      profileId,
      controller.signal,
    );
    setPage(null);
    setFailed(false);
    const more = () => {
      next.current = null;
      setLoading(true);
      void pages.next().then(
        (result) => {
          if (controller.signal.aborted) return;
          if (!result.done) {
            setPage(result.value);
            if (result.value.more) next.current = more;
          }
          setLoading(false);
        },
        () => {
          if (controller.signal.aborted) return;
          setFailed(true);
          setLoading(false);
        },
      );
    };
    more();
    return () => {
      controller.abort();
      next.current = null;
      void pages.return(undefined);
    };
  }, [client, capabilities, profileId, signature, revision]);
  return {
    page,
    loading,
    failed,
    loadMore: () => next.current?.(),
    refresh: () => setRevision((n) => n + 1),
  };
}
