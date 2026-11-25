/*
 * The app registry. The shell, the launcher and the command line all read this list.
 * Each load() is a dynamic import, so every app ships as its own chunk.
 * This file is shared. Do not change it without telling every coder.
 */
import type { AppDefinition, AppId } from './types';

export const registry: readonly AppDefinition[] = [
  {
    id: 'home',
    title: 'Home',
    mnemonic: 'HOME',
    defaultSize: { width: 880, height: 600 },
    minSize: { width: 360, height: 280 },
    load: () => import('./apps/home/index'),
  },
  {
    id: 'terminal',
    title: 'Terminal',
    mnemonic: 'TERM',
    defaultSize: { width: 720, height: 460 },
    minSize: { width: 360, height: 240 },
    load: () => import('./apps/terminal/index'),
  },
  {
    id: 'files',
    title: 'Files',
    mnemonic: 'FILES',
    defaultSize: { width: 760, height: 500 },
    minSize: { width: 360, height: 260 },
    load: () => import('./apps/files/index'),
  },
  {
    id: 'viewer',
    title: 'Viewer',
    mnemonic: 'VIEW',
    defaultSize: { width: 720, height: 560 },
    minSize: { width: 320, height: 240 },
    load: () => import('./apps/viewer/index'),
  },
  {
    id: 'results',
    title: 'Results',
    mnemonic: 'RESULTS',
    defaultSize: { width: 860, height: 540 },
    minSize: { width: 360, height: 260 },
    load: () => import('./apps/results/index'),
  },
  {
    id: 'orderbook',
    title: 'Order book',
    mnemonic: 'MM',
    defaultSize: { width: 900, height: 600 },
    minSize: { width: 420, height: 320 },
    load: () => import('./apps/orderbook/index'),
  },
  {
    id: 'chess',
    title: 'Chess',
    mnemonic: 'CHESS',
    defaultSize: { width: 820, height: 620 },
    minSize: { width: 360, height: 400 },
    load: () => import('./apps/chess/index'),
  },
  {
    id: 'orbit',
    title: 'Orbit',
    mnemonic: 'ORBIT',
    defaultSize: { width: 820, height: 600 },
    minSize: { width: 360, height: 320 },
    load: () => import('./apps/orbit/index'),
  },
  {
    id: 'contact',
    title: 'Contact',
    mnemonic: 'CONTACT',
    defaultSize: { width: 480, height: 420 },
    minSize: { width: 320, height: 260 },
    load: () => import('./apps/contact/index'),
  },
];

export function getApp(id: AppId): AppDefinition {
  const found = registry.find((app) => app.id === id);
  if (!found) {
    throw new Error(`No app is registered with the id "${id}".`);
  }
  return found;
}

/** Find an app by its command line code. The match ignores case. */
export function findByMnemonic(mnemonic: string): AppDefinition | undefined {
  const wanted = mnemonic.trim().toUpperCase();
  return registry.find((app) => app.mnemonic === wanted);
}
