/*
 * Runs the demo engine off the main thread when the browser has Web Workers.
 * Where it does not (unit tests, or a worker that fails to start) the same search runs
 * on the main thread with a shorter time budget.
 */
import { search, type SearchResult } from './engine';

export interface EngineRequest {
  fen: string;
  depth: number;
  history?: readonly string[];
  variety?: number;
}

export interface WorkerRequest {
  id: number;
  fen: string;
  depth: number;
  history: string[];
  variety: number;
}

export type WorkerReply = { id: number; result: SearchResult } | { id: number; error: string };

/** The part of a Worker that the client uses. Tests pass a fake. */
export interface WorkerLike {
  postMessage(message: WorkerRequest): void;
  terminate(): void;
  onmessage: ((event: MessageEvent<WorkerReply>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
}

export interface EngineClient {
  search(request: EngineRequest): Promise<SearchResult>;
  dispose(): void;
}

/** A search on the main thread blocks the page, so it gets less time. */
const MAIN_THREAD_BUDGET_MS = 150;

function startWorker(): WorkerLike | null {
  if (typeof Worker === 'undefined') return null;
  try {
    return new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }
}

interface Job {
  request: EngineRequest;
  resolve: (result: SearchResult) => void;
  reject: (reason: Error) => void;
}

export function createEngineClient(start: () => WorkerLike | null = startWorker): EngineClient {
  const pending = new Map<number, Job>();
  let worker = start();
  let nextId = 1;
  let disposed = false;

  const closed = (): Error => new Error('The engine was closed.');

  const runHere = (job: Job): void => {
    setTimeout(() => {
      if (disposed) {
        job.reject(closed());
        return;
      }
      try {
        job.resolve(search(job.request.fen, { ...job.request, timeBudgetMs: MAIN_THREAD_BUDGET_MS }));
      } catch (error) {
        job.reject(error instanceof Error ? error : new Error('The search failed.'));
      }
    }, 0);
  };

  /** The worker broke. Stop using it and finish the waiting searches on the main thread. */
  const leaveWorker = (): void => {
    worker?.terminate();
    worker = null;
    const jobs = [...pending.values()];
    pending.clear();
    jobs.forEach(runHere);
  };

  if (worker) {
    worker.onmessage = (event) => {
      const reply = event.data;
      const job = pending.get(reply.id);
      if (!job) return;
      pending.delete(reply.id);
      if ('result' in reply) job.resolve(reply.result);
      else job.reject(new Error(reply.error));
    };
    worker.onerror = leaveWorker;
  }

  return {
    search(request) {
      return new Promise<SearchResult>((resolve, reject) => {
        const job: Job = { request, resolve, reject };
        if (disposed) {
          reject(closed());
          return;
        }
        if (!worker) {
          runHere(job);
          return;
        }
        const id = nextId;
        nextId += 1;
        pending.set(id, job);
        worker.postMessage({
          id,
          fen: request.fen,
          depth: request.depth,
          history: [...(request.history ?? [])],
          variety: request.variety ?? 0,
        });
      });
    },
    dispose() {
      disposed = true;
      worker?.terminate();
      worker = null;
      // No search is left hanging: each one still waiting is told the engine has gone.
      const jobs = [...pending.values()];
      pending.clear();
      jobs.forEach((job) => job.reject(closed()));
    },
  };
}
