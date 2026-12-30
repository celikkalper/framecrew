/** The numbers of the Instagram accounts as the office server keeps them (apps/server/src/instagramStatistics.js). */
import { shiftDay, sum, type Change, type Period } from './statistics';

export type InstagramMetric = 'views' | 'reach' | 'interactions' | 'visits' | 'followers';
export interface InstagramDay { date: string; views?: number; reach?: number; interactions?: number; visits?: number; /** New followers; only for accounts with at least 100. */ gained?: number }
/** Meta leaves numbers out for posts from before the account became a professional one. */
export interface InstagramPost { id: string; title: string; url: string | null; publishedAt: string | null; kind: 'reel' | 'carousel' | 'video' | 'image'; /** Missing when the account hides them. */ likes: number | null; comments: number; views?: number; reach?: number; saved?: number; shares?: number; interactions?: number; /** How long a reel is watched on average. */ seconds?: number }
export interface InstagramStory { id: string; title: string; url: string | null; publishedAt: string | null; views?: number; reach?: number; replies?: number; shares?: number; /** Fewer than five people saw it so far, so Meta gives no numbers. */ few?: boolean }
export interface InstagramNumbers {
  checkedAt: string;
  state: 'ok' | 'noPermission';
  totals: { followers: number | null; posts: number };
  /** One a day, written by the office itself. */ snapshots: { date: string; followers: number | null }[];
  days: InstagramDay[];
  /** People reached in the whole period, each counted once. Meta counts at most 30 days together. */ reach: Partial<Record<7 | 28, Change>>;
  posts: InstagramPost[];
  stories: InstagramStory[];
}
export interface InstagramAccount { slug: string; name: string; connected: boolean; username: string | null; numbers: InstagramNumbers | null }

export const lastInstagramDay = (accounts: InstagramAccount[]): string | null => accounts.flatMap(({ numbers }) => numbers?.days.at(-1)?.date ?? numbers?.snapshots.at(-1)?.date ?? []).sort().at(-1) ?? null;

/** One number per day; null where nothing is known. */
export function instagramDaily({ days, snapshots }: InstagramNumbers, metric: InstagramMetric, end: string, length: number): (number | null)[] {
  const values = new Map<string, number>();
  if (metric === 'followers') {
    snapshots.forEach(({ date, followers }, index) => { const before = snapshots[index - 1]?.followers; if (followers !== null && before !== null && before !== undefined) values.set(date, followers - before); });
    for (const { date, gained } of days) if (gained !== undefined) values.set(date, gained);
  } else for (const day of days) if (day[metric] !== undefined) values.set(day.date, day[metric]);
  return Array.from({ length }, (_, index) => values.get(shiftDay(end, index - length + 1)) ?? null);
}

/** The period and the one before it; the earlier one only when every day of it is known. */
export function instagramChange(numbers: InstagramNumbers, metric: InstagramMetric, end: string, period: Period): Change {
  if (metric === 'reach') return period === 90 ? { now: null, before: null } : numbers.reach[period] ?? { now: null, before: null };
  const values = instagramDaily(numbers, metric, end, period * 2);
  const before = values.slice(0, period);
  return { now: sum(values.slice(period)), before: before.includes(null) ? null : sum(before) };
}

export const postOrders = ['views', 'newest', 'interactions'] as const;
export type PostOrder = (typeof postOrders)[number];
export type PostRow = InstagramPost & { channel: string };
/** The posts of all accounts in one list; those without the number come last. */
export function sortedPosts(accounts: InstagramAccount[], order: PostOrder): PostRow[] {
  const rows = accounts.flatMap(({ slug, numbers }) => (numbers?.posts ?? []).map((post) => ({ ...post, channel: slug })));
  const newest = (a: PostRow, b: PostRow) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '');
  return rows.sort((a, b) => (order === 'newest' ? 0 : (b[order] ?? -1) - (a[order] ?? -1)) || newest(a, b));
}
export const newestStories = (accounts: InstagramAccount[]) => accounts.flatMap(({ slug, numbers }) => (numbers?.stories ?? []).map((story) => ({ ...story, channel: slug }))).sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
