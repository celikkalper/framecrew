import { expect, it } from 'vitest';
import type { CalendarItem, CalendarStatus } from '../live/liveConnection';
import { postGroups } from './posts';

const post = (id: string, status: CalendarStatus, at: string | null): CalendarItem => ({ id, channel: 'a', video: id, title: id, status, at, short: true, kind: 'instagram', url: null, studio: null, cover: null, views: null, checkedAt: null });

it('puts what goes out next first, a failed post on top, and the newest that is out', () => {
  const groups = postGroups([post('old', 'published', '2026-12-01T10:00:00Z'), post('new', 'published', '2026-12-20T10:00:00Z'), post('late', 'scheduled', '2027-01-09T10:00:00Z'), post('soon', 'scheduled', '2027-01-02T10:00:00Z'), post('failed', 'notPosted', '2027-01-05T10:00:00Z'), post('idea', 'idea', null), post('ready', 'ready', '2027-01-03T10:00:00Z')]);
  expect(groups.map(({ id, items }) => [id, items.map((item) => item.id)])).toEqual([['next', ['failed', 'soon', 'late']], ['making', ['ready', 'idea']], ['out', ['new', 'old']]]);
  expect(postGroups([])).toEqual([]);
});
