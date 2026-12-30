// The numbers of the connected TikTok accounts, for the Statistics tab. Only reads.
// TikTok tells totals and no history, so the office writes them down once a day in workspace/.office/statistics/tiktok/<channel>.json.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { channelsDir, listChannels } from './channels.js';
import { byDate, localDay, statisticsDir } from './statistics.js';
import { listTikTok, openTikTok } from './tiktok.js';

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
export const tiktokFile = (dir, slug) => path.join(dir, 'tiktok', `${slug}.json`);
const videoFields = ['id', 'title', 'video_description', 'create_time', 'share_url', 'duration', 'view_count', 'like_count', 'comment_count', 'share_count'];
/** 20 videos an answer; an account with more than 2000 public videos has no use for the very old ones here. */
const pages = 100;
/** The list on the screen; the sums count all videos. */
const kept = 200;
const firstLine = (text) => String(text ?? '').split('\n').map((line) => line.trim()).find(Boolean)?.slice(0, 120) ?? '';

async function readVideos(account) {
  const videos = new Map();
  let cursor;
  for (let page = 0; page < pages; page += 1) {
    const data = await account.ask('video/list', { fields: videoFields, body: { max_count: 20, ...(cursor === undefined ? {} : { cursor }) } });
    for (const item of data.videos ?? []) videos.set(item.id, {
      id: String(item.id), title: firstLine(item.title || item.video_description), url: item.share_url ?? null, publishedAt: item.create_time ? new Date(item.create_time * 1000).toISOString() : null,
      length: item.duration ?? null, views: item.view_count ?? 0, likes: item.like_count ?? 0, comments: item.comment_count ?? 0, shares: item.share_count ?? 0,
    });
    if (!data.has_more || data.cursor === cursor) break;
    cursor = data.cursor;
  }
  return [...videos.values()];
}

/**
 * What was won since the last reading, video by video: a video that was deleted or made private takes nothing away.
 * A video that was not there last time counts whole only if it went out since then; else it was private before.
 */
function won(videos, before) {
  const known = new Map(before.videos.map((video) => [video.id, video]));
  const sum = { views: 0, likes: 0, comments: 0, shares: 0 };
  for (const video of videos) {
    const old = known.get(video.id) ?? (video.publishedAt >= before.checkedAt ? { views: 0, likes: 0, comments: 0, shares: 0 } : null);
    if (old) for (const key of Object.keys(sum)) sum[key] += video[key] - old[key];
  }
  return sum;
}

/** Asks TikTok for one account and writes what it answers. Returns { channel, place, error? }. */
export async function collectTikTok(slug, { dir = statisticsDir, now = () => new Date(), open = openTikTok } = {}) {
  const result = { channel: slug, place: 'tiktok' };
  const account = open(slug);
  if (!account) return { ...result, error: 'notConnected' };
  const file = tiktokFile(dir, slug);
  const saved = readJson(file);
  // Another account was connected to this folder: its numbers do not continue the old ones.
  const before = saved?.accountId === account.account.id ? saved : null;
  const checkedAt = now().toISOString();
  const today = localDay(now());
  let state = 'ok';
  const guarded = async (work, otherwise) => { try { return await work(); } catch (error) { if (error.reason !== 'permission') throw error; state = 'noPermission'; return otherwise; } };
  try {
    const user = await guarded(async () => (await account.ask('user/info', { fields: ['follower_count', 'likes_count', 'video_count'] })).user ?? {}, {});
    const videos = await guarded(() => readVideos(account), null);
    const totals = { followers: user.follower_count ?? null, likes: user.likes_count ?? null, videos: user.video_count ?? videos?.length ?? null };
    let days = before?.days ?? [];
    if (videos && before?.videos && before.videosAt) {
      const more = won(videos, { videos: before.videos, checkedAt: before.videosAt });
      const day = days.find((item) => item.date === today);
      days = byDate(days, [{ date: today, ...Object.fromEntries(Object.entries(more).map(([key, value]) => [key, (day?.[key] ?? 0) + value])) }]);
    }
    const value = { accountId: account.account.id, username: account.account.username, name: account.account.name, checkedAt, state, totals, snapshots: byDate(before?.snapshots, [{ date: today, followers: totals.followers }]), days, videos: videos ?? before?.videos ?? [], videosAt: videos ? checkedAt : before?.videosAt ?? null };
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(`${file}.new`, `${JSON.stringify(value)}\n`);
    renameSync(`${file}.new`, file);
    return { ...result, state };
  } catch (error) {
    return { ...result, error: ['token', 'client', 'limit', 'offline'].includes(error.reason) ? error.reason : error.message };
  }
}

export async function collectTikToks({ root = channelsDir, connections = listTikTok, ...options } = {}) {
  const here = new Set(listChannels(root).map((channel) => channel.slug));
  return Promise.all(connections().filter(({ slug }) => here.has(slug)).map(({ slug }) => collectTikTok(slug, options)));
}

/** For the screen: null where the channel has no TikTok account; without what only the office needs. */
export function readTikTok(slug, { dir = statisticsDir, connected, named }) {
  // A channel that only names TikTok in its profile is shown as not connected.
  if (!connected && !named) return null;
  const { accountId: _accountId, videosAt: _videosAt, ...numbers } = connected ? readJson(tiktokFile(dir, slug)) ?? {} : {};
  return { connected, username: numbers.username ?? null, numbers: numbers.checkedAt ? { ...numbers, videos: [...numbers.videos].sort((a, b) => b.views - a.views || String(b.publishedAt).localeCompare(String(a.publishedAt))).slice(0, kept) } : null };
}
