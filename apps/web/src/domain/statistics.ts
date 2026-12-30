/** The numbers of the channels as the office server keeps them (apps/server/src/statistics.js). */
import type { InstagramAccount } from './instagramStatistics';
import type { TikTokAccount } from './tiktokStatistics';

export type Period = 7 | 28 | 90;
export type Metric = 'views' | 'minutes' | 'subscribers' | 'likes' | 'comments' | 'revenue';
export interface DayNumbers { date: string; views: number; minutes: number; percentage: number; gained: number; lost: number; /** Missing in numbers read before the office asked for them. */ likes?: number; comments?: number; /** US dollars; missing where YouTube has not settled it. */ revenue?: number }
export interface Snapshot { date: string; subscribers: number | null; views: number }
export interface VideoNumbers { id: string; title: string; publishedAt: string | null; short: boolean; views: number; likes: number; comments: number }
export interface BestVideo { id: string; views: number; minutes: number; percentage: number; gained: number; revenue?: number }
export interface Numbers {
  checkedAt: string;
  /** 'ok', 'noPermission' (connected before the office asked for statistics), 'apiOff', or YouTube's own words. */
  analytics: string;
  /** 'ok', 'noPermission', 'notMonetized' (not in the YouTube Partner Program), or YouTube's own words. */
  revenue?: string;
  totals: { subscribers: number | null; views: number; videos: number };
  /** One a day, written by the office itself. */
  snapshots: Snapshot[];
  /** From YouTube Analytics; days without a view are left out by YouTube. */
  days: DayNumbers[];
  best: Partial<Record<Period, BestVideo[]>>;
  videos: VideoNumbers[];
}
export interface StatisticsChannel { slug: string; name: string; logo: string | null; connected: boolean; numbers: Numbers | null; /** False for a profile that lives elsewhere alone. */ youtube?: boolean; instagram?: Omit<InstagramAccount, 'slug' | 'name'> | null; tiktok?: Omit<TikTokAccount, 'slug' | 'name'> | null }
export interface Statistics { channels: StatisticsChannel[] }

const dayLength = 86_400_000;
export const shiftDay = (date: string, count: number) => new Date(Date.parse(`${date}T00:00:00Z`) + count * dayLength).toISOString().slice(0, 10);
const measured = (numbers: Numbers) => numbers.analytics === 'ok' && numbers.days.length > 0;
export const earns = (numbers: Numbers) => measured(numbers) && numbers.revenue === 'ok' && numbers.days.some((day) => day.revenue !== undefined);

/** The last day all numbers go up to. YouTube Analytics is two or three days behind. */
export function lastDay(channels: StatisticsChannel[]): string | null {
  const all = channels.flatMap(({ numbers }) => (numbers ? [numbers] : []));
  const exact = all.filter(measured).map((numbers) => numbers.days.at(-1)!.date);
  return (exact.length ? exact : all.flatMap((numbers) => numbers.snapshots.at(-1)?.date ?? [])).sort().at(-1) ?? null;
}

/** Revenue is settled later than views, so its periods end on a day of their own: the last one known. */
export const lastRevenueDay = (channels: StatisticsChannel[]): string | null =>
  channels.flatMap(({ numbers }) => (numbers && earns(numbers) ? [numbers.days.filter((day) => day.revenue !== undefined).at(-1)!.date] : [])).sort().at(-1) ?? null;

/** One number per day; null where nothing is known. */
export function daily(numbers: Numbers, metric: Metric, end: string, length: number): (number | null)[] {
  const values = new Map<string, number>();
  let from: string | null = null;
  if (metric === 'revenue') {
    if (earns(numbers)) {
      const known = numbers.days.filter((day) => day.revenue !== undefined);
      for (const day of known) values.set(day.date, day.revenue!);
      from = '';
    }
  } else if (metric === 'likes' || metric === 'comments') {
    const known = measured(numbers) ? numbers.days.filter((day) => day[metric] !== undefined) : [];
    if (known.length) from = '';
    for (const day of known) values.set(day.date, day[metric]!);
  } else if (measured(numbers)) {
    from = ''; // YouTube was asked for the whole time: a day it leaves out had no views
    for (const day of numbers.days) values.set(day.date, metric === 'views' ? day.views : metric === 'minutes' ? day.minutes : day.gained - day.lost);
  } else if (metric !== 'minutes') {
    const read = (snapshot: Snapshot) => (metric === 'views' ? snapshot.views : snapshot.subscribers);
    numbers.snapshots.forEach((snapshot, index) => {
      const [now, before] = [read(snapshot), index ? read(numbers.snapshots[index - 1]!) : null];
      if (now === null || before === null) return;
      from ??= snapshot.date;
      values.set(snapshot.date, now - before);
    });
  }
  return Array.from({ length }, (_, index) => { const date = shiftDay(end, index - length + 1); return from !== null && date >= from ? values.get(date) ?? 0 : null; });
}

export interface Change { now: number | null; before: number | null }
export const sum = (values: (number | null)[]) => (values.some((value) => value !== null) ? values.reduce<number>((total, value) => total + (value ?? 0), 0) : null);
/** The period and the one before it; the earlier one only when every day of it is known. */
export function change(numbers: Numbers, metric: Metric, end: string, period: Period): Change {
  const values = daily(numbers, metric, end, period * 2);
  const before = values.slice(0, period);
  return { now: sum(values.slice(period)), before: before.includes(null) ? null : sum(before) };
}

/** The channels to add up. One that was measured for only a part of the period would look like a jump next to the others, so it waits until its days are complete; when none is complete, all count. */
export function countable(channels: StatisticsChannel[], metric: Metric, end: string, period: Period): StatisticsChannel[] {
  if (metric === 'revenue') return channels.filter(({ numbers }) => numbers && earns(numbers));
  const whole = channels.filter(({ numbers }) => numbers && !daily(numbers, metric, end, period).includes(null));
  return whole.length ? whole : channels.filter(({ numbers }) => numbers);
}

/** Several channels together. They are compared with before only when that is known for all of them. */
export function together(parts: Change[]): Change {
  const known = parts.filter((part) => part.now !== null);
  return { now: sum(known.map((part) => part.now)), before: known.length && known.every((part) => part.before !== null) ? sum(known.map((part) => part.before)) : null };
}
export const percentChange = ({ now, before }: Change) => (now === null || !before || before < 0 ? null : Math.round(((now - before) / before) * 100));

/** How much of a video people watch on average, weighted by the views of each day. */
export function watched(numbers: Numbers, end: string, period: Period): number | null {
  if (!measured(numbers)) return null;
  const days = numbers.days.filter((day) => day.date > shiftDay(end, -period) && day.date <= end);
  const views = days.reduce((total, day) => total + day.views, 0);
  return views ? Math.round(days.reduce((total, day) => total + day.percentage * day.views, 0) / views) : null;
}

const newVideo = 7 * dayLength;
/** Views against the middle of this channel's other videos of the same kind; 'new' in the first week, null with too few to compare. */
export function standing(video: VideoNumbers, videos: VideoNumbers[], now = Date.now()): number | 'new' | null {
  const old = (item: VideoNumbers) => item.publishedAt !== null && now - Date.parse(item.publishedAt) >= newVideo;
  if (!old(video)) return 'new';
  const others = videos.filter((item) => item.id !== video.id && item.short === video.short && old(item)).map((item) => item.views).sort((a, b) => a - b);
  if (others.length < 4) return null;
  const middle = others.length % 2 ? others[others.length >> 1]! : (others[others.length / 2 - 1]! + others[others.length / 2]!) / 2;
  return middle ? video.views / middle : null;
}

export interface VideoRow { channel: string; video: VideoNumbers; views: number; percentage: number | null; revenue: number | null; standing: number | 'new' | null }
/** The videos seen most: in the period when YouTube tells that for every channel shown, else since they came out. */
export function bestVideos(channels: StatisticsChannel[], period: Period, now = Date.now()): { inPeriod: boolean; rows: VideoRow[] } {
  const all = channels.flatMap(({ slug, numbers }) => (numbers ? [{ slug, numbers }] : []));
  const inPeriod = all.length > 0 && all.every(({ numbers }) => measured(numbers));
  const rows = all.flatMap(({ slug, numbers }): VideoRow[] => {
    const row = (video: VideoNumbers, views: number, percentage: number | null, revenue: number | null = null) => ({ channel: slug, video, views, percentage, revenue, standing: standing(video, numbers.videos, now) });
    if (!inPeriod) return numbers.videos.map((video) => row(video, video.views, null));
    return (numbers.best[period] ?? []).flatMap((best) => { const video = numbers.videos.find((item) => item.id === best.id); return video ? [row(video, best.views, best.percentage, numbers.revenue === 'ok' ? best.revenue ?? null : null)] : []; });
  });
  return { inPeriod, rows: rows.sort((a, b) => b.views - a.views) };
}

/** What came out last, with all views since then. */
export const newestVideos = ({ slug, numbers }: StatisticsChannel, now = Date.now()): VideoRow[] =>
  [...numbers?.videos ?? []].filter((video) => video.publishedAt !== null).sort((a, b) => b.publishedAt!.localeCompare(a.publishedAt!))
    .map((video) => ({ channel: slug, video, views: video.views, percentage: null, revenue: null, standing: standing(video, numbers!.videos, now) }));
