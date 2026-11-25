/*
 * Deep links. The hash "#/app/chess" opens the chess app.
 * Arguments follow a question mark: "#/app/viewer?file=projects/orbit".
 */
import { isAppId, type AppArgs, type AppId } from '../types';

export interface DeepLink {
  appId: AppId;
  args?: AppArgs;
}

const PREFIX = '#/app/';

export function parseDeepLink(hash: string): DeepLink | null {
  if (!hash.startsWith(PREFIX)) {
    return null;
  }
  const rest = hash.slice(PREFIX.length);
  const queryStart = rest.indexOf('?');
  const id = queryStart === -1 ? rest : rest.slice(0, queryStart);
  if (!isAppId(id)) {
    return null;
  }
  if (queryStart === -1) {
    return { appId: id };
  }
  const args: AppArgs = {};
  for (const [key, value] of new URLSearchParams(rest.slice(queryStart + 1))) {
    args[key] = value;
  }
  return Object.keys(args).length > 0 ? { appId: id, args } : { appId: id };
}

export function formatDeepLink(appId: AppId, args?: AppArgs): string {
  const query = args ? new URLSearchParams(args).toString() : '';
  return query ? `${PREFIX}${appId}?${query}` : `${PREFIX}${appId}`;
}
