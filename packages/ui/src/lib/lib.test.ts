import { expect, test } from 'vitest';
import { buildHash, parseHash, tableRoute } from './route.js';
import { parseQueryText, parseSortText, sortTextFor } from './queryText.js';

test('round trips the selection and query for an unusual table name', () => {
  const route = tableRoute('orders / sales?#', {
    filter: "{status:'paid'}",
    sort: '{id:-1}',
    view: 'json',
    page: 2,
    row: '3',
  });
  expect(parseHash(buildHash(route))).toEqual(route);
});

test('accepts relaxed JSON and validates sort directions', () => {
  expect(parseQueryText("{status:'paid',}")).toEqual({ ok: true, value: { status: 'paid' } });
  expect(parseQueryText('{amount:NaN}').ok).toBe(false);
  expect(parseSortText(sortTextFor('a"b', -1))).toEqual({ ok: true, value: { 'a"b': -1 } });
  expect(parseSortText('{a:2}').ok).toBe(false);
});

test('schema diagram has its own shareable route', () => {
  expect(buildHash({ name: 'diagram' })).toBe('#/diagram');
  expect(parseHash('#/diagram')).toEqual({ name: 'diagram' });
  expect(parseHash('#/t/diagram')).toEqual(tableRoute('diagram'));
});

import { anchoredScroll } from './useCanvasZoom';

test('zoom stays under the pointer as the diagram grows beyond the viewport', () => {
  expect(anchoredScroll(0, 800, 600, 1, 2, 450)).toBe(250);
  expect(anchoredScroll(250, 800, 600, 2, 1, 450)).toBe(0);
  expect(anchoredScroll(200, 800, 1200, 1, 1.5, 300)).toBe(450);
});

import { formatBytes } from './format';

test('storage formats binary units and keeps its own route', () => {
  expect(formatBytes(0)).toBe('0 B');
  expect(formatBytes(1024)).toBe('1 KiB');
  expect(formatBytes(1.5 * 1024 * 1024)).toBe('1.5 MiB');
  expect(parseHash(buildHash({ name: 'storage' }))).toEqual({ name: 'storage' });
  expect(parseHash('#/t/storage')).toEqual(tableRoute('storage'));
});
