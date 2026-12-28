import { feedQuery } from './feed-query';

const MINE = '01890a5d-ac96-774b-bcce-b302099a8057';
const OTHER = '01890a5d-ac96-774b-bcce-b302099a8059';
const NOW = new Date('2026-12-27T12:00:00.000Z');

const build = (
  filters: Parameters<typeof feedQuery>[0],
  clubs = [MINE],
  cursor: Parameters<typeof feedQuery>[2] = null,
) => feedQuery(filters, clubs, cursor, NOW);

describe('feedQuery', () => {
  it('reads public posts and those of the reader’s clubs', () => {
    const query = build({})!;
    expect(query.sql).toContain(`p.visibility = 'PUBLIC'`);
    expect(query.sql).toContain(`p.visibility = 'WORKSPACE'`);
    expect(query.values).toContainEqual([MINE]);
  });

  it('reads public posts only for someone in no club', () => {
    expect(build({}, [])!.sql).not.toContain('WORKSPACE');
  });

  it('reads one half when the visibility is chosen', () => {
    expect(build({ visibility: 'PUBLIC' })!.sql).not.toContain('WORKSPACE');
    expect(build({ visibility: 'WORKSPACE' })!.sql).not.toContain('PUBLIC');
  });

  it('narrows to one club, in any letter case', () => {
    const query = build({ workspaceId: MINE.toUpperCase() }, [MINE, OTHER])!;
    expect(query.sql).not.toContain('PUBLIC');
    expect(query.values).toContainEqual([MINE]);
  });

  it('has nothing to read for a club the reader is not in', () => {
    expect(build({ workspaceId: OTHER })).toBeNull();
  });

  it('has nothing to read when the filters contradict each other', () => {
    expect(build({ workspaceId: MINE, visibility: 'PUBLIC' })).toBeNull();
    expect(build({ visibility: 'WORKSPACE' }, [])).toBeNull();
  });

  it('counts "since" back from now', () => {
    expect(build({ since: 'week' })!.values).toContainEqual(
      new Date('2026-12-20T12:00:00.000Z'),
    );
  });

  it('starts both halves after the cursor, never with OFFSET', () => {
    const at = new Date('2026-12-01T00:00:00.000Z');
    const query = build({}, [MINE], { at, id: OTHER })!;
    expect(query.values.filter((value) => value === OTHER)).toHaveLength(2);
    expect(query.sql).not.toMatch(/offset/i);
  });
});
