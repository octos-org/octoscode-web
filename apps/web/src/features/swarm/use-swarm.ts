import { useCallback, useEffect, useRef, useState } from "react";
import {
  SwarmHttpError,
  type DispatchCosts,
  type DispatchDetail,
  type DispatchRow,
  type SwarmApi,
} from "./api.ts";

export function failure(error: unknown) {
  if (error instanceof SwarmHttpError) {
    switch (error.status) {
      case 400:
      case 413:
      case 422:
        return "The server rejected the request. Check the contract or review fields.";
      case 401:
      case 403:
        return "This connection cannot access Swarm.";
      case 404:
      case 503:
        return "Swarm is unavailable on this server.";
      default:
        return "Swarm request failed.";
    }
  }
  return "Could not verify the server response.";
}

type Snapshot = {
  list: DispatchRow[] | null;
  detail: DispatchDetail | null;
  costs: DispatchCosts | null;
  listError: string;
  detailError: string;
  costsError: string;
  missing: boolean;
};
const empty: Snapshot = {
  list: null,
  detail: null,
  costs: null,
  listError: "",
  detailError: "",
  costsError: "",
  missing: false,
};

export function useSwarm(api: SwarmApi, id: string) {
  const [view, setView] = useState({ api, id, data: empty });
  const [live, setLive] = useState(false);
  const refreshRef = useRef<() => void>(() => {});
  const refresh = useCallback(() => refreshRef.current(), []);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let reconnect: ReturnType<typeof setTimeout>;
    let polling: ReturnType<typeof setTimeout>;
    let busy = false;
    let again = false;
    let watching = false;
    let stream: AbortController | undefined;
    setLive(false);
    function schedule() {
      if (signal.aborted || timer !== undefined) return;
      timer = setTimeout(() => {
        timer = undefined;
        void read();
      }, 180);
    }
    async function connect() {
      if (signal.aborted || !watching) return;
      stream = new AbortController();
      const current = stream;
      try {
        await api.watch(
          current.signal,
          () => {
            setLive(true);
            schedule();
          },
          schedule,
        );
      } catch {
        // A disconnected stream has no replay cursor. Repair from REST before
        // showing the next connection as live.
      } finally {
        if (!current.signal.aborted && !signal.aborted) {
          setLive(false);
          reconnect = setTimeout(() => void connect(), 5000);
        }
      }
    }
    async function read() {
      if (signal.aborted) return;
      if (busy) {
        again = true;
        return;
      }
      busy = true;
      clearTimeout(polling);
      let data = { ...empty };
      let retryList = false;
      try {
        data.list = await api.list(signal);
        if (signal.aborted) return;
        if (!watching) {
          watching = true;
          void connect();
        }
        if (id) {
          const [detail, costs] = await Promise.allSettled([
            api.detail(id, signal),
            api.costs(id, signal),
          ]);
          if (detail.status === "fulfilled") data.detail = detail.value;
          else if (
            detail.reason instanceof SwarmHttpError &&
            detail.reason.status === 404
          )
            data.missing = true;
          else data.detailError = failure(detail.reason);
          if (costs.status === "fulfilled") data.costs = costs.value;
          else data.costsError = failure(costs.reason);
        }
      } catch (error) {
        data = { ...empty, listError: failure(error) };
        // Keep following an active selection across transient transport loss.
        // An authoritative refusal drops both the view and the subscription.
        retryList =
          Boolean(id || watching) &&
          (error instanceof TypeError ||
            (watching &&
              error instanceof SwarmHttpError &&
              error.status >= 500));
        if (!retryList) {
          watching = false;
          stream?.abort();
          clearTimeout(reconnect);
          if (!signal.aborted) setLive(false);
        }
      } finally {
        busy = false;
        if (!signal.aborted) {
          setView({ api, id, data });
          if (again) {
            again = false;
            schedule();
          }
          // Core indexes the dispatch after its final event. A reload can land in that gap.
          else if (data.missing || retryList)
            polling = setTimeout(() => void read(), 5000);
        }
      }
    }
    refreshRef.current = schedule;
    void read();
    return () => {
      controller.abort();
      stream?.abort();
      clearTimeout(timer);
      clearTimeout(reconnect);
      clearTimeout(polling);
    };
  }, [api, id]);
  return {
    data: view.api === api && view.id === id ? view.data : empty,
    live,
    refresh,
  };
}
