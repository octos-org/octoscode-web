interface Job {
  code: string;
  language: string;
  receive: (html: string | undefined) => void;
}

let worker: Worker | undefined;
let active: Job | undefined;
const queue = new Set<Job>();

function startNext() {
  if (active || !worker) return;
  for (const job of queue) {
    active = job;
    worker.postMessage({ code: job.code, language: job.language });
    break;
  }
}

/** Unmounted blocks and superseded streaming revisions leave the queue. */
export function requestCodeHighlight(job: Job): () => void {
  if (!worker) {
    try {
      worker = new Worker(new URL("./highlight.worker.ts", import.meta.url), {
        type: "module",
      });
    } catch {
      return () => {};
    }
    worker.onmessage = (event: MessageEvent<string | undefined>) => {
      const done = active;
      active = undefined;
      if (done && queue.delete(done)) done.receive(event.data);
      startNext();
    };
    const release = () => {
      window.removeEventListener("pagehide", onPageHide);
      worker?.terminate();
      worker = undefined;
      active = undefined;
      queue.clear();
    };
    const onPageHide = (event: PageTransitionEvent) => {
      // On reload, terminate before WebKit cancels the module fetch. A tab
      // entering the back-forward cache keeps its worker and pending blocks.
      if (!event.persisted) release();
    };
    window.addEventListener("pagehide", onPageHide);
    worker.onerror = release;
  }
  queue.add(job);
  startNext();
  return () => {
    queue.delete(job);
  };
}
