import { describe, expect, it } from 'vitest';
import { bestVideos, change, countable, daily, lastDay, lastRevenueDay, newestVideos, percentChange, shiftDay, standing, together, watched, type Numbers, type StatisticsChannel, type VideoNumbers } from './statistics';

const end = '2026-12-23';
const numbers = (more: Partial<Numbers>): Numbers => ({ checkedAt: '', analytics: 'ok', totals: { subscribers: 1, views: 1, videos: 1 }, snapshots: [], days: [], best: {}, videos: [], ...more });
const day = (back: number, views: number, percentage = 40) => ({ date: shiftDay(end, -back), views, minutes: views * 2, percentage, gained: 3, lost: 1 });
const channel = (slug: string, value: Numbers | null): StatisticsChannel => ({ slug, name: slug, logo: null, connected: true, numbers: value });
const video = (id: string, views: number, daysOld = 30): VideoNumbers => ({ id, title: id, publishedAt: new Date(Date.parse(end) - daysOld * 86_400_000).toISOString(), short: false, views, likes: 0, comments: 0 });

describe('statistics', () => {
  it('adds up a period and the one before; days YouTube leaves out had no views', () => {
    const value = numbers({ days: [day(8, 50), day(2, 60), day(0, 40)] });
    expect(change(value, 'views', end, 7)).toEqual({ now: 100, before: 50 });
    expect(change(value, 'minutes', end, 7).now).toBe(200);
    expect(change(value, 'subscribers', end, 7).now).toBe(4);
    expect(percentChange({ now: 100, before: 50 })).toBe(100);
    expect(percentChange({ now: 100, before: 0 })).toBeNull();
    expect(watched(numbers({ days: [day(1, 30, 20), day(0, 10, 60)] }), end, 7)).toBe(30);
  });

  it('without YouTube Analytics it uses what the office wrote down, and claims nothing about the time before', () => {
    const value = numbers({ analytics: 'noPermission', snapshots: [{ date: shiftDay(end, -3), subscribers: 10, views: 100 }, { date: shiftDay(end, -1), subscribers: 12, views: 180 }, { date: end, subscribers: 11, views: 200 }] });
    expect(daily(value, 'views', end, 4)).toEqual([null, null, 80, 20]);
    expect(change(value, 'subscribers', end, 7)).toEqual({ now: 1, before: null });
    expect(change(value, 'minutes', end, 7)).toEqual({ now: null, before: null });
    expect(change(numbers({ analytics: 'noPermission', snapshots: value.snapshots.slice(0, 1) }), 'views', end, 7).now).toBeNull();
  });

  it('counts likes and comments, and leaves them open where YouTube has not told them', () => {
    const value = numbers({ days: [{ ...day(8, 50), likes: 4, comments: 1 }, { ...day(2, 60), likes: 6, comments: 0 }, { ...day(0, 40), likes: 2, comments: 3 }] });
    expect(change(value, 'likes', end, 7)).toEqual({ now: 8, before: 4 });
    expect(change(value, 'comments', end, 7)).toEqual({ now: 3, before: 1 });
    expect(change(numbers({ days: [day(0, 40)] }), 'likes', end, 7)).toEqual({ now: null, before: null });
    expect(change(numbers({ analytics: 'noPermission', snapshots: [{ date: shiftDay(end, -1), subscribers: 1, views: 1 }, { date: end, subscribers: 2, views: 9 }] }), 'comments', end, 7).now).toBeNull();
  });

  it('compares channels together only when all of them have a time before', () => {
    expect(together([{ now: 5, before: 4 }, { now: null, before: null }])).toEqual({ now: 5, before: 4 });
    expect(together([{ now: 5, before: 4 }, { now: 5, before: null }])).toEqual({ now: 10, before: null });
    expect(lastDay([channel('a', numbers({ days: [day(0, 1)] })), channel('b', numbers({ analytics: 'x', snapshots: [{ date: '2026-12-26', subscribers: 1, views: 1 }] }))])).toBe(end);
    expect(lastDay([channel('a', null)])).toBeNull();
  });

  it('leaves a channel with missing days out of the sum as long as another one is complete', () => {
    const whole = channel('a', numbers({ days: [day(0, 5)] }));
    const started = channel('b', numbers({ analytics: 'noPermission', snapshots: [{ date: shiftDay(end, -1), subscribers: 1, views: 1 }, { date: end, subscribers: 1, views: 9 }] }));
    expect(countable([whole, started], 'views', end, 7)).toEqual([whole]);
    expect(countable([started, channel('c', null)], 'views', end, 7)).toEqual([started]);
  });

  it('counts revenue up to its own last day and only for channels that earn', () => {
    const paid = channel('a', numbers({ revenue: 'ok', days: [{ ...day(8, 1), revenue: 1 }, { ...day(3, 1), revenue: 2.5 }, { ...day(2, 1), revenue: 0.5 }, day(0, 1)] }));
    const other = channel('b', numbers({ revenue: 'notMonetized', days: [day(0, 1)] }));
    const last = lastRevenueDay([paid, other])!;
    expect(last).toBe(shiftDay(end, -2));
    expect(change(paid.numbers!, 'revenue', last, 7)).toEqual({ now: 4, before: 0 });
    expect(countable([paid, other], 'revenue', last, 7)).toEqual([paid]);
    expect(change(other.numbers!, 'revenue', last, 7).now).toBeNull();
    expect(lastRevenueDay([other])).toBeNull();
  });

  it('sets a video against the middle of the others, not in its first week and not against too few', () => {
    const videos = [video('a', 300), video('b', 100), video('c', 100), video('d', 50), video('e', 200), video('f', 9, 2)];
    const now = Date.parse(end);
    expect(standing(videos[0]!, videos, now)).toBe(3);
    expect(standing(videos[5]!, videos, now)).toBe('new');
    expect(standing(videos[0]!, videos.slice(0, 3), now)).toBeNull();
  });

  it('lists the newest videos of one channel first', () => {
    expect(newestVideos(channel('a', numbers({ videos: [video('old', 9, 40), video('new', 1, 2), { ...video('undated', 3), publishedAt: null }] })), Date.parse(end)).map((row) => row.video.id)).toEqual(['new', 'old']);
    expect(newestVideos(channel('a', null))).toEqual([]);
  });

  it('lists the views of the period only when every channel has them', () => {
    const exact = channel('a', numbers({ days: [day(0, 5)], videos: [video('one', 900)], best: { 28: [{ id: 'one', views: 12, minutes: 1, percentage: 40, gained: 0 }, { id: 'gone', views: 5, minutes: 1, percentage: 1, gained: 0 }] } }));
    expect(bestVideos([exact], 28)).toMatchObject({ inPeriod: true, rows: [{ views: 12, percentage: 40 }] });
    expect(bestVideos([exact, channel('b', numbers({ analytics: 'apiOff', videos: [video('two', 50)] }))], 28)).toMatchObject({ inPeriod: false, rows: [{ views: 900 }, { views: 50 }] });
  });
});
