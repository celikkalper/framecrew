/** The numbers of the TikTok accounts as the office server keeps them (apps/server/src/tiktokStatistics.js). */
import { shiftDay, sum, type Change, type Period } from './statistics';

export type TikTokMetric = 'views' | 'followers' | 'likes' | 'comments' | 'shares';
export interface TikTokVideo { id: string; title: string; url: string | null; publishedAt: string | null; /** Seconds. */ length: number | null; views: number; likes: number; comments: number; shares: number }
export interface TikTokNumbers {
  checkedAt: string;
  /** TikTok was not allowed to tell some of them. */ state: 'ok' | 'noPermission';
  name: string;
  totals: { followers: number | null; likes: number | null; videos: number | null };
  /** One a day, written by the office itself: TikTok tells no history. */ snapshots: { date: string; followers: number | null }[];
  /** What the videos won between two readings, on the day of the later one. */ days: { date: string; views: number; likes: number; comments: number; shares: number }[];
  videos: TikTokVideo[];
}
export interface TikTokAccount { slug: string; name: string; connected: boolean; username: string | null; numbers: TikTokNumbers | null }

export const lastTikTokDay = (accounts: TikTokAccount[]): string | null => accounts.flatMap(({ numbers }) => numbers?.snapshots.at(-1)?.date ?? []).sort().at(-1) ?? null;
/** The first day with something won; the numbers before it are unknown. */
export const firstTikTokDay = ({ snapshots }: TikTokNumbers): string | null => snapshots[1]?.date ?? null;

/** One number per day; null where the office did not look. What came in between stands on the day it looked again. */
export function tiktokDaily({ days, snapshots }: TikTokNumbers, metric: TikTokMetric, end: string, length: number): (number | null)[] {
  const values = new Map<string, number>();
  if (metric === 'followers') snapshots.forEach(({ date, followers }, index) => { const before = snapshots[index - 1]?.followers; if (followers !== null && before !== null && before !== undefined) values.set(date, followers - before); });
  else for (const day of days) values.set(day.date, day[metric]);
  return Array.from({ length }, (_, index) => values.get(shiftDay(end, index - length + 1)) ?? null);
}

/** The period and the one before it; the earlier one only when the office was already looking when it began. */
export function tiktokChange(numbers: TikTokNumbers, metric: TikTokMetric, end: string, period: Period): Change {
  const values = tiktokDaily(numbers, metric, end, period * 2);
  const first = firstTikTokDay(numbers);
  return { now: sum(values.slice(period)), before: first && first <= shiftDay(end, 1 - period * 2) ? sum(values.slice(0, period)) : null };
}

export const videoOrders = ['views', 'newest', 'likes'] as const;
export type VideoOrder = (typeof videoOrders)[number];
export type TikTokRow = TikTokVideo & { channel: string };
/** The videos of all accounts in one list. */
export const sortedTikToks = (accounts: TikTokAccount[], order: VideoOrder): TikTokRow[] => accounts.flatMap(({ slug, numbers }) => (numbers?.videos ?? []).map((video) => ({ ...video, channel: slug })))
  .sort((a, b) => (order === 'newest' ? 0 : b[order] - a[order]) || (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
