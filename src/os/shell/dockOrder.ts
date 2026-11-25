/*
 * The order of the dock, in groups. The Menu lists the apps in the same order.
 * The Menu tile comes first. A rule is drawn before each group.
 * The Reader is not here: it opens only with something to show.
 */
import type { AppId } from '../types';

export const DOCK_GROUPS: readonly (readonly AppId[])[] = [
  ['home', 'results', 'experience', 'contact'],
  ['orderbook', 'chess', 'orbit'],
  ['terminal', 'files'],
];

export const DOCK_APPS: readonly AppId[] = DOCK_GROUPS.flat();
