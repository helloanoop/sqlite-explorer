/** Return the absolute result index. Home and End are local to the current page. */
export function rowDestination(key: string, index: number, skip: number, limit: number, total: number) {
  const end = Math.min(skip + limit, total) - 1;
  if (end < skip) return null;
  const current = skip + Math.max(0, index);
  switch (key) {
    case 'ArrowDown':
      return Math.min(skip + index + 1, total - 1);
    case 'ArrowUp':
      return index < 0 ? end : Math.max(current - 1, 0);
    case 'Home':
      return skip;
    case 'End':
      return end;
    case 'PageDown':
      return Math.min(current + limit, total - 1);
    case 'PageUp':
      return Math.max(current - limit, 0);
    default:
      return null;
  }
}
