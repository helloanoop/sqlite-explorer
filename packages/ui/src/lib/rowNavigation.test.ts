import { expect, test } from 'vitest';
import { rowDestination } from './rowNavigation';

test('arrow keys enter the current page and cross page boundaries', () => {
  const move = (key: string, index: number) => rowDestination(key, index, 10, 10, 23);
  expect(move('ArrowDown', -1)).toBe(10);
  expect(move('ArrowUp', -1)).toBe(19);
  expect(move('ArrowDown', 9)).toBe(20);
  expect(move('ArrowUp', 0)).toBe(9);
  expect(move('Home', 5)).toBe(10);
  expect(move('End', 5)).toBe(19);
});

test('navigation respects result boundaries, partial pages and unrelated keys', () => {
  expect(rowDestination('ArrowUp', 0, 0, 10, 23)).toBe(0);
  expect(rowDestination('ArrowDown', 2, 20, 10, 23)).toBe(22);
  expect(rowDestination('End', 0, 20, 10, 23)).toBe(22);
  expect(rowDestination('PageDown', 7, 10, 10, 23)).toBe(22);
  expect(rowDestination('PageUp', 2, 20, 10, 23)).toBe(12);
  expect(rowDestination('ArrowDown', -1, 0, 10, 0)).toBeNull();
  expect(rowDestination('Tab', 0, 0, 10, 23)).toBeNull();
});
