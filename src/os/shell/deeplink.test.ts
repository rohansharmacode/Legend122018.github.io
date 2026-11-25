import { describe, expect, it } from 'vitest';
import { formatDeepLink, parseDeepLink } from './deeplink';

describe('parseDeepLink', () => {
  it('reads an app id', () => {
    expect(parseDeepLink('#/app/chess')).toEqual({ appId: 'chess' });
  });

  it('reads arguments after a question mark', () => {
    expect(parseDeepLink('#/app/viewer?file=projects%2Forbit')).toEqual({
      appId: 'viewer',
      args: { file: 'projects/orbit' },
    });
  });

  it('gives null for anything that is not a known app link', () => {
    expect(parseDeepLink('')).toBeNull();
    expect(parseDeepLink('#projects')).toBeNull();
    expect(parseDeepLink('#/app/')).toBeNull();
    expect(parseDeepLink('#/app/unknown')).toBeNull();
  });
});

describe('formatDeepLink', () => {
  it('round trips through parseDeepLink', () => {
    const hash = formatDeepLink('viewer', { file: 'projects/orbit' });
    expect(parseDeepLink(hash)).toEqual({ appId: 'viewer', args: { file: 'projects/orbit' } });
    expect(formatDeepLink('chess')).toBe('#/app/chess');
  });
});
