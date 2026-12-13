import { expect, test } from 'vitest';
import { rowReferences } from './references';
import { parseHash, tableRoute } from './route';

const composite = {
  id: 0,
  table: 'team / member',
  pairs: [
    { source: 'teamId', target: 'team' },
    { source: 'uid', target: 'user id' },
  ],
};

test('each composite key component points to the same fully filtered parent row', () => {
  const row = { teamId: 0, uid: "a #?/&'", unrelated: 'keep out of link' };
  const links = rowReferences(row, [composite]);
  const [link] = links.get('uid')!;
  expect(links.get('teamId')).toEqual([link]);
  expect(parseHash(link!.href)).toEqual(
    tableRoute(composite.table, {
      row: '1',
      filter: JSON.stringify({ team: 0, 'user id': row.uid }),
    }),
  );
});

test('incomplete references are skipped and overlapping keys remain distinct', () => {
  expect(rowReferences({ uid: null, teamId: 4 }, [composite]).size).toBe(0);
  expect(rowReferences({ uid: 1 }, [composite]).size).toBe(0);
  const links = rowReferences({ teamId: 5, uid: '' }, [
    composite,
    { id: 1, table: 'teams', pairs: [{ source: 'teamId', target: 'id' }] },
  ]);
  expect(links.get('teamId')?.map((link) => link.label)).toEqual(['team / member (team, user id)', 'teams.id']);
});
