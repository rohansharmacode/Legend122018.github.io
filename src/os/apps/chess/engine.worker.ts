/*
 * Web Worker wrapper for the demo engine. The search runs here so the page stays responsive.
 * engineClient.ts starts this file and talks to it.
 */
import { search } from './engine';
import type { WorkerReply, WorkerRequest } from './engineClient';

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { id, fen, depth, history, variety } = event.data;
  let reply: WorkerReply;
  try {
    reply = { id, result: search(fen, { depth, history, variety }) };
  } catch (error) {
    reply = { id, error: error instanceof Error ? error.message : 'The search failed.' };
  }
  self.postMessage(reply);
};
