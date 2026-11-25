/*
 * The app registry. The shell, the Menu and the Console all read this list.
 * Each load() is a dynamic import, so every app ships as its own chunk.
 * Titles are the plain names a visitor reads everywhere: dock, desktop, Menu, Help and window
 * titles. Mnemonics are the desk tags shown beside them. The ids are the folder names.
 * The content windows (Competitions, Experience, Files, Reader) ask for 800px of height:
 * on a laptop they open as tall as the room above the dock, so no row hides below them.
 * This file is shared. Do not change it without telling every coder.
 */
import type { AppDefinition, AppId } from './types';

export const registry: readonly AppDefinition[] = [
  {
    id: 'home',
    title: 'Summary',
    mnemonic: 'TS',
    defaultSize: { width: 1000, height: 752 },
    minSize: { width: 360, height: 280 },
    load: () => import('./apps/home/index'),
  },
  {
    id: 'terminal',
    title: 'Console',
    mnemonic: 'CLI',
    defaultSize: { width: 800, height: 480 },
    minSize: { width: 360, height: 240 },
    load: () => import('./apps/terminal/index'),
  },
  {
    id: 'files',
    title: 'Files',
    mnemonic: 'CAB',
    defaultSize: { width: 560, height: 800 },
    minSize: { width: 320, height: 260 },
    load: () => import('./apps/files/index'),
  },
  {
    id: 'viewer',
    title: 'Reader',
    mnemonic: 'LST',
    defaultSize: { width: 640, height: 800 },
    minSize: { width: 320, height: 240 },
    load: () => import('./apps/viewer/index'),
  },
  {
    id: 'results',
    title: 'Competitions',
    mnemonic: 'TAPE',
    defaultSize: { width: 720, height: 800 },
    minSize: { width: 360, height: 260 },
    load: () => import('./apps/results/index'),
  },
  {
    id: 'experience',
    title: 'Experience',
    mnemonic: 'SEAT',
    // Wide enough that each role summary takes few lines and all seven roles fit at 1440x900.
    defaultSize: { width: 880, height: 800 },
    minSize: { width: 360, height: 260 },
    load: () => import('./apps/experience/index'),
  },
  {
    id: 'orderbook',
    title: 'Market maker',
    mnemonic: 'MM',
    defaultSize: { width: 900, height: 640 },
    minSize: { width: 420, height: 320 },
    load: () => import('./apps/orderbook/index'),
  },
  {
    id: 'chess',
    title: 'Chess',
    mnemonic: 'CHESS',
    defaultSize: { width: 860, height: 680 },
    minSize: { width: 360, height: 400 },
    load: () => import('./apps/chess/index'),
  },
  {
    id: 'orbit',
    title: 'Orbit',
    mnemonic: 'ORB',
    defaultSize: { width: 720, height: 600 },
    minSize: { width: 360, height: 320 },
    load: () => import('./apps/orbit/index'),
  },
  {
    id: 'contact',
    title: 'Contact',
    mnemonic: 'MAIL',
    defaultSize: { width: 480, height: 320 },
    minSize: { width: 320, height: 220 },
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
