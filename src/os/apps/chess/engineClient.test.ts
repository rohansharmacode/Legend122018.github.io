// @vitest-environment node
import { Chess } from 'chess.js';
import { describe, expect, it, vi } from 'vitest';
import type { SearchResult } from './engine';
import { createEngineClient, type WorkerLike, type WorkerReply, type WorkerRequest } from './engineClient';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** A stand-in for a Worker that records what it is sent. */
function fakeWorker() {
  const sent: WorkerRequest[] = [];
  const terminate = vi.fn<() => void>();
  const worker: WorkerLike = {
    postMessage: (message) => {
      sent.push(message);
    },
    terminate,
    onmessage: null,
    onerror: null,
  };
  const reply = (data: WorkerReply) => worker.onmessage?.({ data } as MessageEvent<WorkerReply>);
  const crash = () => worker.onerror?.({} as ErrorEvent);
  return { worker, sent, terminate, reply, crash };
}

const RESULT: SearchResult = { move: { from: 'e2', to: 'e4', san: 'e4' }, score: 20, depth: 2, nodes: 99 };

describe('createEngineClient', () => {
  it('searches on the main thread when there is no worker', async () => {
    const client = createEngineClient(() => null);
    const result = await client.search({ fen: START, depth: 2 });
    expect(new Chess(START).moves()).toContain(result.move?.san);
    client.dispose();
  });

  it('works with the default start when the runtime has no Worker', async () => {
    expect(typeof Worker).toBe('undefined');
    const client = createEngineClient();
    const result = await client.search({ fen: START, depth: 1 });
    expect(result.move).not.toBeNull();
    client.dispose();
  });

  it('sends a plain request to the worker and resolves with its reply', async () => {
    const { worker, sent, reply } = fakeWorker();
    const client = createEngineClient(() => worker);
    const promise = client.search({ fen: START, depth: 3, history: ['a', 'b'], variety: 15 });
    expect(sent).toEqual([{ id: 1, fen: START, depth: 3, history: ['a', 'b'], variety: 15 }]);
    reply({ id: 1, result: RESULT });
    await expect(promise).resolves.toEqual(RESULT);
  });

  it('matches replies to requests by id', async () => {
    const { worker, sent, reply } = fakeWorker();
    const client = createEngineClient(() => worker);
    const first = client.search({ fen: START, depth: 1 });
    const second = client.search({ fen: START, depth: 2 });
    expect(sent.map((message) => message.id)).toEqual([1, 2]);
    reply({ id: 2, result: { ...RESULT, depth: 2 } });
    reply({ id: 1, result: { ...RESULT, depth: 1 } });
    reply({ id: 7, result: RESULT });
    expect((await first).depth).toBe(1);
    expect((await second).depth).toBe(2);
  });

  it('rejects when the worker reports an error', async () => {
    const { worker, reply } = fakeWorker();
    const client = createEngineClient(() => worker);
    const promise = client.search({ fen: START, depth: 1 });
    reply({ id: 1, error: 'broken' });
    await expect(promise).rejects.toThrow('broken');
  });

  it('finishes waiting searches on the main thread when the worker breaks', async () => {
    const { worker, sent, terminate, crash } = fakeWorker();
    const client = createEngineClient(() => worker);
    const waiting = client.search({ fen: START, depth: 1 });
    crash();
    expect(terminate).toHaveBeenCalled();
    expect((await waiting).move).not.toBeNull();
    const later = await client.search({ fen: START, depth: 1 });
    expect(later.move).not.toBeNull();
    expect(sent).toHaveLength(1);
  });

  it('rejects a position that chess.js cannot read', async () => {
    const client = createEngineClient(() => null);
    await expect(client.search({ fen: 'not a position', depth: 1 })).rejects.toThrow();
  });

  it('terminates the worker when disposed and refuses new work', async () => {
    const { worker, terminate } = fakeWorker();
    const client = createEngineClient(() => worker);
    client.dispose();
    expect(terminate).toHaveBeenCalled();
    await expect(client.search({ fen: START, depth: 1 })).rejects.toThrow();
  });

  it('rejects a search that is still with the worker when disposed', async () => {
    const { worker, reply } = fakeWorker();
    const client = createEngineClient(() => worker);
    const waiting = client.search({ fen: START, depth: 1 });
    client.dispose();
    await expect(waiting).rejects.toThrow('The engine was closed.');
    // A reply that arrives late is dropped.
    reply({ id: 1, result: RESULT });
  });

  it('rejects a search that is waiting for the main thread when disposed', async () => {
    const client = createEngineClient(() => null);
    const waiting = client.search({ fen: START, depth: 1 });
    client.dispose();
    await expect(waiting).rejects.toThrow('The engine was closed.');
  });
});
