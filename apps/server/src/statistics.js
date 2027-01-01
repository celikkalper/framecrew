// The numbers of the connected YouTube channels, for the Statistics tab. Only reads from YouTube.
// Two sources: the ordinary connection gives subscribers, views and videos (the office writes them down once a day, so a course builds up);
// YouTube Analytics gives watch time, subscribers won and lost, likes, comments, revenue and the days before, when the connection has the permission for it.
// Kept in <channel>/.office/statistics.json (see channelData.js): it goes along with the channel, and going back to a restore point does not lose days.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ownFile, saveOwn } from './channelData.js';
import { channelsDir, listChannels } from './channels.js';
import { openedVideos, watchingAt } from './openings.js';
import { accessToken, listConnections } from './youtube.js';

const fileOf = (root, slug) => ownFile(root, slug, 'statistics.json', path.join('statistics', `${slug}.json`));
export const periods = [7, 28, 90];
const keepDays = 400;
const dayLength = 86_400_000;
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
export const localDay = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const dayBefore = (day, count) => new Date(Date.parse(`${day}T00:00:00Z`) - count * dayLength).toISOString().slice(0, 10);
/** New numbers replace those of the same day; what they leave out (revenue that could not be read this time) stays. */
export const byDate = (before = [], next = []) => [...[...before, ...next].reduce((all, entry) => all.set(entry.date, { ...all.get(entry.date), ...entry }), new Map()).values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-keepDays);
const seconds = (duration) => { const part = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(duration ?? ''); return part ? [86400, 3600, 60, 1].reduce((sum, size, index) => sum + size * Number(part[index + 1] ?? 0), 0) : 0; };

/** Why YouTube Analytics said no: the API is off in the Google project, or the connection was made without the permission. */
export function refusal(status, data) {
  const reasons = [...(data?.error?.errors ?? []), ...(data?.error?.details ?? [])].map((item) => item.reason);
  if (reasons.some((reason) => ['SERVICE_DISABLED', 'accessNotConfigured'].includes(reason))) return 'apiOff';
  if (reasons.some((reason) => ['ACCESS_TOKEN_SCOPE_INSUFFICIENT', 'insufficientPermissions', 'insufficientScopes'].includes(reason)) || (status === 403 && /scope/i.test(data?.error?.message ?? ''))) return 'noPermission';
  return data?.error?.message ?? `YouTube returned ${status}`;
}

const video = (item) => ({
  id: item.id, title: item.snippet?.title ?? '', publishedAt: item.snippet?.publishedAt ?? null, short: seconds(item.contentDetails?.duration) <= 180,
  views: Number(item.statistics?.viewCount ?? 0), likes: Number(item.statistics?.likeCount ?? 0), comments: Number(item.statistics?.commentCount ?? 0),
});

/** Asks YouTube for one channel and writes what it answers. Returns { channel, error? }. */
export async function collectChannel(slug, { root = channelsDir, fetchImpl = fetch, now = () => new Date(), connections = listConnections, tokenFor = (name) => accessToken({ slug: name, fetchImpl }) } = {}) {
  const connection = connections().find((item) => item.slug === slug);
  if (!connection) return { channel: slug, error: 'notConnected' };
  const file = fileOf(root, slug);
  const saved = readJson(file);
  try {
    const token = await tokenFor(slug);
    const get = async (url) => {
      const response = await fetchImpl(url, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000) });
      return { ok: response.ok, status: response.status, data: await response.json().catch(() => ({})) };
    };
    const ask = async (place) => {
      const { ok, status, data } = await get(`https://www.googleapis.com/youtube/v3/${place}`);
      if (!ok) throw new Error(data.error?.message ?? `YouTube returned ${status}`);
      return data.items ?? [];
    };
    const mine = await ask('channels?part=snippet,statistics,contentDetails&mine=true');
    const channel = connection.channelId ? mine.find((item) => item.id === connection.channelId) : mine[0];
    if (!channel) return { channel: slug, error: 'otherChannel' };
    // Another channel was connected to this folder: its numbers do not continue the old ones.
    const before = saved?.channelId === channel.id ? saved : null;
    const totals = { subscribers: channel.statistics?.hiddenSubscriberCount ? null : Number(channel.statistics?.subscriberCount ?? 0), views: Number(channel.statistics?.viewCount ?? 0), videos: Number(channel.statistics?.videoCount ?? 0) };

    // Watch time and the days before
    let analytics = 'ok';
    let days = [];
    const best = {};
    const report = async (query) => {
      const { ok, status, data } = await get(`https://youtubeanalytics.googleapis.com/v2/reports?${new URLSearchParams({ ids: `channel==${channel.id}`, ...query })}`);
      if (!ok) throw Object.assign(new Error('analytics'), { status, refused: refusal(status, data) });
      const names = (data.columnHeaders ?? []).map((column) => column.name);
      return (data.rows ?? []).map((row) => Object.fromEntries(names.map((name, index) => [name, row[index]])));
    };
    try {
      const today = now().toISOString().slice(0, 10);
      const rows = await report({ startDate: dayBefore(today, 2 * periods.at(-1) + 5), endDate: today, dimensions: 'day', sort: 'day', metrics: 'views,estimatedMinutesWatched,averageViewPercentage,subscribersGained,subscribersLost,likes,comments' });
      days = rows.map((row) => ({ date: row.day, views: row.views, minutes: row.estimatedMinutesWatched, percentage: Math.round(row.averageViewPercentage * 10) / 10, gained: row.subscribersGained, lost: row.subscribersLost, likes: row.likes, comments: row.comments }));
      const end = days.at(-1)?.date;
      if (end) for (const length of periods) {
        const top = await report({ startDate: dayBefore(end, length - 1), endDate: end, dimensions: 'video', sort: '-views', maxResults: 25, metrics: 'views,estimatedMinutesWatched,averageViewPercentage,subscribersGained' });
        best[length] = top.map((row) => ({ id: row.video, views: row.views, minutes: row.estimatedMinutesWatched, percentage: Math.round(row.averageViewPercentage * 10) / 10, gained: row.subscribersGained }));
      }
    } catch (error) {
      if (!error.refused) throw error;
      analytics = error.refused;
    }

    // Revenue has a permission of its own, and YouTube refuses it (403) for a channel that is not in the Partner Program.
    let revenue = connection.revenue ? 'ok' : 'noPermission';
    if (analytics === 'ok' && connection.revenue && days.length) {
      const end = days.at(-1).date;
      const money = (start, query) => report({ startDate: start, endDate: end, currency: 'USD', metrics: 'estimatedRevenue', ...query });
      try {
        const rows = new Map((await money(days[0].date, { dimensions: 'day', sort: 'day' })).map((row) => [row.day, row.estimatedRevenue]));
        const known = [...rows.keys()].at(-1) ?? '';
        // YouTube settles revenue later than views: days after the last known one stay open instead of counting as zero.
        for (const day of days) if (day.date <= known) day.revenue = rows.get(day.date) ?? 0;
        for (const length of periods) if (best[length].length) {
          const earned = new Map((await money(dayBefore(end, length - 1), { dimensions: 'video', sort: '-estimatedRevenue', maxResults: 200 })).map((row) => [row.video, row.estimatedRevenue]));
          for (const item of best[length]) item.revenue = earned.get(item.id) ?? 0;
        }
      } catch (error) {
        if (!error.refused) throw error;
        revenue = error.status === 403 && error.refused !== 'apiOff' ? 'notMonetized' : before?.revenue ?? error.refused;
      }
    }

    // The newest videos and the ones seen most
    const uploads = channel.contentDetails?.relatedPlaylists?.uploads;
    const newest = uploads ? await ask(`playlistItems?part=contentDetails&maxResults=50&playlistId=${encodeURIComponent(uploads)}`).catch(() => []) : [];
    const ids = [...new Set([...newest.map((item) => item.contentDetails?.videoId), ...Object.values(best).flat().map((item) => item.id)])].filter((id) => /^[\w-]{5,20}$/.test(id ?? ''));
    const videos = [];
    const lengths = new Map();
    for (let start = 0; start < ids.length; start += 50) videos.push(...(await ask(`videos?part=snippet,statistics,contentDetails,status&maxResults=50&id=${ids.slice(start, start + 50).join(',')}`)).filter((item) => item.status?.privacyStatus !== 'private').map((item) => { lengths.set(item.id, seconds(item.contentDetails?.duration)); return video(item); }));

    // How many were still watching after the opening: only for videos whose kind of opening is known, and again once a week.
    const starts = { ...before?.starts };
    if (analytics === 'ok') for (const { id, kind } of openedVideos(path.join(root, slug))) {
      const found = ['long', 'shorts'].includes(kind) && videos.find((item) => item.id === id);
      if (!found || now() - Date.parse(found.publishedAt) < 7 * dayLength || now() - Date.parse(starts[id]?.at ?? 0) < 7 * dayLength) continue;
      try {
        const rows = await report({ startDate: found.publishedAt.slice(0, 10), endDate: now().toISOString().slice(0, 10), dimensions: 'elapsedVideoTimeRatio', metrics: 'audienceWatchRatio', filters: `video==${id}` });
        const watching = watchingAt(rows.map((row) => [row.elapsedVideoTimeRatio, row.audienceWatchRatio]), lengths.get(id));
        if (watching !== null) starts[id] = { watching, at: now().toISOString() };
      } catch { break; /* the other numbers are not lost for it; asked again next time */ }
    }


    saveOwn(file, {
      channelId: channel.id, checkedAt: now().toISOString(), analytics, revenue, totals,
      snapshots: byDate(before?.snapshots, [{ date: localDay(now()), subscribers: totals.subscribers, views: totals.views }]),
      days: byDate(before?.days, days), best: analytics === 'ok' ? best : before?.best ?? {}, videos, ...(Object.keys(starts).length ? { starts } : {}),
    });
    return { channel: slug, analytics };
  } catch (error) {
    return { channel: slug, error: error.message };
  }
}

export const collectAll = ({ connections = listConnections, root = channelsDir, ...options } = {}) => {
  const here = new Set(listChannels(root).map((channel) => channel.slug));
  return Promise.all(connections().filter(({ slug }) => here.has(slug)).map(({ slug }) => collectChannel(slug, { root, connections, ...options })));
};

/** What the screen shows: every channel folder with the last answer. */
export function readStatistics({ root = channelsDir } = {}) {
  return { channels: listChannels(root).map(({ slug, name, logo, connected }) => {
    const { channelId: _channelId, ...saved } = readJson(fileOf(root, slug)) ?? {};
    return { slug, name, logo, connected, numbers: connected && saved.checkedAt ? saved : null };
  }) };
}
