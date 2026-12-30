import { expect, test } from 'vitest';
import { lastTikTokDay, sortedTikToks, tiktokChange, tiktokDaily, type TikTokAccount, type TikTokNumbers } from './tiktokStatistics';
import { shiftDay } from './statistics';

const end = '2026-12-30';
const video = (id: string, views: number, likes: number, publishedAt: string) => ({ id, title: id, url: null, publishedAt, length: 20, views, likes, comments: 0, shares: 0 });
const numbers = (length: number, more: Partial<TikTokNumbers> = {}): TikTokNumbers => ({ checkedAt: `${end}T12:00:00Z`, state: 'ok', name: 'A', totals: { followers: 1, likes: 1, videos: 1 }, snapshots: Array.from({ length }, (_, index) => ({ date: shiftDay(end, index - length + 1), followers: 100 + index * 2 })), days: Array.from({ length: length - 1 }, (_, index) => ({ date: shiftDay(end, index - length + 2), views: 10, likes: 1, comments: 0, shares: 0 })), videos: [], ...more });
const account = (slug: string, own: TikTokNumbers | null): TikTokAccount => ({ slug, name: slug, connected: true, username: null, numbers: own });

test('the first reading alone shows nothing won', () => {
  expect(tiktokChange(numbers(1), 'views', end, 7)).toEqual({ now: null, before: null });
  expect(lastTikTokDay([account('a', numbers(1)), account('b', null)])).toBe(end);
});

test('a period is compared only when the office was looking from its start', () => {
  expect(tiktokChange(numbers(15), 'views', end, 7)).toEqual({ now: 70, before: 70 });
  expect(tiktokChange(numbers(14), 'views', end, 7)).toEqual({ now: 70, before: null });
  expect(tiktokChange(numbers(15), 'followers', end, 7)).toEqual({ now: 14, before: 14 });
});

test('days on which the office was closed are gaps, and their numbers are in the next day', () => {
  const gap = numbers(0, { snapshots: [{ date: '2026-12-26', followers: 5 }, { date: end, followers: 9 }], days: [{ date: end, views: 40, likes: 0, comments: 0, shares: 0 }] });
  expect(tiktokDaily(gap, 'views', end, 3)).toEqual([null, null, 40]);
  expect(tiktokDaily(gap, 'followers', end, 3)).toEqual([null, null, 4]);
});

test('videos of all accounts in the order asked for', () => {
  const accounts = [account('a', numbers(1, { videos: [video('old', 90, 1, '2026-12-01'), video('new', 5, 9, '2026-12-29')] })), account('b', numbers(1, { videos: [video('mid', 50, 3, '2026-12-10')] })), account('c', null)];
  expect(sortedTikToks(accounts, 'views').map(({ id }) => id)).toEqual(['old', 'mid', 'new']);
  expect(sortedTikToks(accounts, 'newest').map(({ id }) => id)).toEqual(['new', 'mid', 'old']);
  expect(sortedTikToks(accounts, 'likes')[0]).toMatchObject({ id: 'new', channel: 'a' });
});
