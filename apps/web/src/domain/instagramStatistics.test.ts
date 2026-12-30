import { describe, expect, it } from 'vitest';
import { instagramChange, instagramDaily, lastInstagramDay, newestStories, sortedPosts, type InstagramAccount, type InstagramNumbers, type InstagramPost } from './instagramStatistics';
import { sampleStatistics } from './sampleStatistics';
import { shiftDay } from './statistics';

const end = '2026-12-29';
const numbers = (more: Partial<InstagramNumbers> = {}): InstagramNumbers => ({ checkedAt: '', state: 'ok', totals: { followers: 10, posts: 1 }, snapshots: [], days: [], reach: {}, posts: [], stories: [], ...more });
const account = (slug: string, more: Partial<InstagramNumbers>): InstagramAccount => ({ slug, name: slug, connected: true, username: slug, numbers: numbers(more) });
const post = (id: string, more: Partial<InstagramPost>): InstagramPost => ({ id, title: id, url: null, publishedAt: '2026-12-01', kind: 'reel', likes: null, comments: 0, ...more });

describe('Instagram statistics', () => {
  it('claims nothing about the time before unless every day of it is known', () => {
    const days = (length: number) => Array.from({ length }, (_, index) => ({ date: shiftDay(end, index - length + 1), views: 2 }));
    expect(instagramChange(numbers({ days: days(14) }), 'views', end, 7)).toEqual({ now: 14, before: 14 });
    expect(instagramChange(numbers({ days: days(13) }), 'views', end, 7)).toEqual({ now: 14, before: null });
    expect(instagramChange(numbers(), 'views', end, 7).now).toBeNull();
  });

  it('takes the people reached from Meta and never adds up days', () => {
    const value = numbers({ days: [{ date: end, reach: 50 }], reach: { 7: { now: 40, before: 0 } } });
    expect(instagramChange(value, 'reach', end, 7)).toEqual({ now: 40, before: 0 });
    expect(instagramChange(value, 'reach', end, 28).now).toBeNull();
    expect(instagramChange(value, 'reach', end, 90).now).toBeNull();
  });

  it('counts new followers from the notes of the office where Meta tells none', () => {
    const snapshots = [{ date: shiftDay(end, -2), followers: 10 }, { date: shiftDay(end, -1), followers: 13 }, { date: end, followers: 12 }];
    expect(instagramDaily(numbers({ snapshots }), 'followers', end, 3)).toEqual([null, 3, -1]);
    expect(instagramDaily(numbers({ snapshots, days: [{ date: end, gained: 4 }] }), 'followers', end, 3)).toEqual([null, 3, 4]);
  });

  it('puts posts of all accounts in one list, those without numbers last', () => {
    const all = [account('a', { posts: [post('low', { views: 5 }), post('none', { publishedAt: '2026-12-20' })] }), account('b', { posts: [post('high', { views: 9 })], stories: [{ id: 's', title: '', url: null, publishedAt: '2026-12-28' }], days: [{ date: end }] })];
    expect(sortedPosts(all, 'views').map(({ id, channel }) => [id, channel])).toEqual([['high', 'b'], ['low', 'a'], ['none', 'a']]);
    expect(sortedPosts(all, 'newest')[0]!.id).toBe('none');
    expect(newestStories(all)).toHaveLength(1);
    expect(lastInstagramDay(all)).toBe(end);
  });

  it('the demo has an account with and one without enough followers', () => {
    const shown = sampleStatistics(new Date('2026-12-30T12:00:00Z')).channels.map(({ instagram }) => instagram?.numbers?.totals.followers ?? null);
    expect(shown).toEqual([2360, null, 84]);
  });
});
