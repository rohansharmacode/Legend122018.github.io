/*
 * Arrow key movement inside a group that is one Tab stop (the dock, the desktop icons).
 * Pure: it reads a key and gives the next index, or null when the key is not for the group.
 */
export type Axis = 'horizontal' | 'vertical';

export function rovingIndex(key: string, index: number, count: number, axis: Axis): number | null {
  if (count <= 0) {
    return null;
  }
  const back = axis === 'horizontal' ? 'ArrowLeft' : 'ArrowUp';
  const forward = axis === 'horizontal' ? 'ArrowRight' : 'ArrowDown';
  switch (key) {
    case back:
      return (index - 1 + count) % count;
    case forward:
      return (index + 1) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}
