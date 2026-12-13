import { expect, test } from 'vitest';
import { buildHash, parseHash, tableRoute } from './route';
import { searchSchema } from './search';

const tables = [
  {
    name: 'orders',
    type: 'table',
    columns: [
      { name: 'customerId', type: 'INTEGER' },
      { name: 'id', type: 'INTEGER' },
    ],
  },
  { name: 'sales', type: 'view', columns: [{ name: 'id', type: 'INTEGER' }] },
];

test('empty search shows only visible tables and views', () => {
  expect(searchSchema(tables, '  ')).toEqual([
    { table: 'orders', column: null, type: 'table' },
    { table: 'sales', column: null, type: 'view' },
  ]);
  expect(searchSchema(tables, 'sessions')).toEqual([]);
});

test('exact matches beat partial matches and keep the parent table', () => {
  expect(searchSchema(tables, ' ID ').map(({ table, column }) => [table, column])).toEqual([
    ['orders', 'id'],
    ['sales', 'id'],
    ['orders', 'customerId'],
  ]);
  for (const text of ['orders.customer', 'CUSTOMER orders']) {
    expect(searchSchema(tables, text)).toEqual([{ table: 'orders', column: 'customerId', type: 'INTEGER' }]);
  }
});

test('selected columns survive reload on the schema tab only', () => {
  const route = tableRoute('a/b', { tab: 'schema', column: 'c & d?#' });
  expect(parseHash(buildHash(route))).toEqual(route);
  expect(parseHash(buildHash({ ...route, tab: 'rows' }))).toEqual(tableRoute('a/b'));
});
