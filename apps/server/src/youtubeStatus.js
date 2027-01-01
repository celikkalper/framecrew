// Asks YouTube how the office's uploaded videos stand (private, scheduled, public), because dates and visibility can be changed in Studio.
// Only reads from YouTube; the answer is written to youtube-status.json in each video folder, and the channel's newest uploads
// (also those made by hand in Studio) to youtube-videos.json in the channel folder. What all of them are about goes to published.md,
// so that a new idea does not repeat an old video (publishedVideos.js).
// A channel without a sign-in on this computer is looked up on YouTube's public pages: what is public shows there, and nothing else.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { channelsDir } from './channels.js';
import { publishedVideo, writePublished } from './publishedVideos.js';
import { videoFolders } from './videoFolders.js';
import { accessToken, listConnections, whoAmI } from './youtube.js';

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };

function uploadedVideos(channelDir) {
  return videoFolders(channelDir).map(({ dir }) => ({ dir, videoId: readJson(path.join(dir, 'upload.json'))?.videoId })).filter(({ videoId }) => /^[\w-]{5,20}$/.test(videoId ?? ''));
}

const statusOf = (item) => ({
  videoId: item.id, privacy: item.status?.privacyStatus ?? 'private',
  ...(item.status?.publishAt ? { publishAt: item.status.publishAt } : {}),
  ...(item.status?.privacyStatus !== 'private' && item.snippet?.publishedAt ? { publishedAt: item.snippet.publishedAt } : {}),
  ...(item.statistics?.viewCount !== undefined ? { views: Number(item.statistics.viewCount) } : {}),
});
const seconds = (duration) => { const part = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(duration ?? ''); return part ? [86400, 3600, 60, 1].reduce((sum, size, index) => sum + size * Number(part[index + 1] ?? 0), 0) : 0; };

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (text) => text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, number, hex, name) => (name ? entities[name] ?? all : String.fromCodePoint(number ? Number(number) : parseInt(hex, 16))));

/** The newest public uploads (YouTube gives 15) from the channel's public feed. */
function readFeed(xml) {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].flatMap(([, entry]) => {
    const part = (pattern) => pattern.exec(entry)?.[1];
    const videoId = part(/<yt:videoId>([\w-]{5,20})<\/yt:videoId>/);
    const published = new Date(part(/<published>([^<]+)<\/published>/) ?? NaN);
    const views = part(/<media:statistics[^>]*views="(\d+)"/);
    if (!videoId || Number.isNaN(published.getTime())) return [];
    return [{ videoId, privacy: 'public', publishedAt: published.toISOString(), ...(views ? { views: Number(views) } : {}), title: plain(part(/<title>([^<]*)<\/title>/) ?? ''), short: /<link[^>]*href="[^"]*\/shorts\//.test(entry) }];
  });
}

/** Without a sign-in. Only tells that a video is public; one that is not seen keeps what was known about it. */
async function refreshPublic(slug, { root, fetchImpl, now, videos }) {
  const dir = path.join(root, slug);
  const channelId = [readJson(path.join(dir, 'youtube.json'))?.channelId, ...videos.map((video) => readJson(path.join(video.dir, 'upload.json'))?.channelId)].find((id) => /^UC[\w-]{10,}$/.test(id ?? ''));
  const nothing = videos.length ? { channel: slug, error: 'notConnected' } : { channel: slug, checked: 0 };
  if (!channelId) return nothing;
  const ask = (url) => fetchImpl(url, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
  const answer = await ask(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`);
  const seen = new Map((answer?.ok ? readFeed(await answer.text().catch(() => '')) : []).map((video) => [video.videoId, video]));
  const listFile = path.join(dir, 'youtube-videos.json');
  const list = readJson(listFile);
  const listed = (Array.isArray(list?.videos) ? list.videos : []).filter((video) => typeof video?.videoId === 'string');
  // The feed is short and sometimes late: a video whose time has come is asked for by itself. YouTube answers only when it is not private.
  const known = [...listed, ...videos.map(({ dir: folder, videoId }) => { const status = readJson(path.join(folder, 'youtube-status.json')); return status?.videoId === videoId ? status : { videoId, privacy: 'private', publishAt: readJson(path.join(folder, 'publish.json'))?.publishAt }; })];
  const due = new Map(known.filter((video) => video.privacy === 'private' && !seen.has(video.videoId) && new Date(video.publishAt ?? NaN).getTime() <= now().getTime()).map((video) => [video.videoId, new Date(video.publishAt).toISOString()]));
  await Promise.all([...due].map(async ([videoId, publishedAt]) => {
    if ((await ask(`https://www.youtube.com/oembed?format=json&url=https://youtu.be/${videoId}`))?.ok) seen.set(videoId, { videoId, privacy: 'public', publishedAt });
  }));
  if (!seen.size) return nothing;
  const checkedAt = now().toISOString();
  for (const { dir: folder, videoId } of videos) {
    const video = seen.get(videoId);
    if (!video) continue;
    const { title, short, ...status } = video;
    writeFileSync(path.join(folder, 'youtube-status.json'), `${JSON.stringify({ ...status, checkedAt }, null, 2)}\n`);
  }
  const before = new Map(listed.map((video) => [video.videoId, video]));
  const fresh = [...seen.values()].filter((video) => video.title || before.has(video.videoId)).map((video) => {
    const old = before.get(video.videoId);
    return { ...video, title: video.title || old.title, short: old?.short ?? video.short, ...(video.views === undefined && old?.views !== undefined ? { views: old.views } : {}), checkedAt };
  });
  // Each video says when it was looked at, because the others were not looked at now.
  const others = listed.filter((video) => !seen.has(video.videoId)).map((video) => ({ ...video, checkedAt: video.checkedAt ?? list.checkedAt }));
  if (fresh.length) writeFileSync(listFile, `${JSON.stringify({ checkedAt: list?.checkedAt ?? checkedAt, videos: [...fresh, ...others].slice(0, 50) }, null, 2)}\n`);
  return { channel: slug, checked: seen.size };
}

/** Returns { channel, checked } or { channel, error: 'notConnected' | 'otherChannel' | 'noAnswer' | <message>, checked? }. */
export async function refreshChannel(slug, { root = channelsDir, fetchImpl = fetch, now = () => new Date(), connections = listConnections, tokenFor = (name) => accessToken({ slug: name, fetchImpl }), channelsOf = (token) => whoAmI({ token, fetchImpl }) } = {}) {
  const videos = uploadedVideos(path.join(root, slug));
  const connection = connections().find((item) => item.slug === slug);
  if (!connection) return refreshPublic(slug, { root, fetchImpl, now, videos });
  // The sign-in ran out or belongs to another account: the reason is told, and what is public is seen all the same.
  const failed = async (error) => { const { checked } = await refreshPublic(slug, { root, fetchImpl, now, videos }).catch(() => ({})); return { channel: slug, error, ...(checked ? { checked } : {}) }; };
  try {
    const token = await tokenFor(slug);
    // With another account every private video would look deleted.
    if (connection.channelId && !(await channelsOf(token)).some((channel) => channel.id === connection.channelId)) return await failed('otherChannel');
    const ask = async (place) => {
      const response = await fetchImpl(`https://www.googleapis.com/youtube/v3/${place}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message ?? `YouTube returned ${response.status}`);
      return data;
    };
    // The list of uploads has the same id as the channel, with UU in front. A channel without a video has no list yet.
    const uploads = [];
    // Only a list that was read to its end may replace the one of before.
    let whole = false;
    if (/^UC[\w-]{10,}$/.test(connection.channelId ?? '')) {
      try {
        for (let page = ''; uploads.length < 2000;) {
          const data = await ask(`playlistItems?part=contentDetails&maxResults=50&playlistId=UU${connection.channelId.slice(2)}${page && `&pageToken=${page}`}`);
          uploads.push(...(data.items ?? []).map((item) => item.contentDetails?.videoId).filter(Boolean));
          page = data.nextPageToken ?? '';
          if (!page) break;
        }
        whole = true;
      } catch { /* no video yet, or YouTube did not answer */ }
    }
    const wanted = [...new Set([...videos.map((video) => video.videoId), ...uploads])];
    const found = new Map();
    for (let start = 0; start < wanted.length; start += 50) for (const item of (await ask(`videos?part=status,snippet,statistics,contentDetails&maxResults=50&id=${wanted.slice(start, start + 50).join(',')}`)).items ?? []) found.set(item.id, item);
    // Nothing at all came back although there are videos: an empty answer, not a channel whose videos are all gone. What is known stays.
    if (videos.length && !found.size) return await failed('noAnswer');
    const checkedAt = now().toISOString();
    for (const { dir, videoId } of videos) {
      const item = found.get(videoId);
      writeFileSync(path.join(dir, 'youtube-status.json'), `${JSON.stringify({ ...(item ? statusOf(item) : { videoId, missing: true }), checkedAt }, null, 2)}\n`);
    }
    const known = [...new Set(uploads)].map((id) => found.get(id)).filter(Boolean).map((item) => ({ item, line: { ...statusOf(item), title: item.snippet?.title ?? '', short: seconds(item.contentDetails?.duration) <= 180 } }));
    const listed = known.slice(0, 50).map(({ line }) => line);
    if (listed.length) writeFileSync(path.join(root, slug, 'youtube-videos.json'), `${JSON.stringify({ checkedAt, videos: listed }, null, 2)}\n`);
    if (whole && known.length) writePublished(path.join(root, slug), known.map(({ item, line }) => publishedVideo(item, line)));
    return { channel: slug, checked: new Set([...videos.map((video) => video.videoId), ...known.map(({ line }) => line).map((video) => video.videoId)]).size };
  } catch (error) {
    return failed(error.message);
  }
}

export async function refreshAll({ root = channelsDir, ...options } = {}) {
  const slugs = existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((entry) => entry.name) : [];
  return Promise.all(slugs.map((slug) => refreshChannel(slug, { root, ...options })));
}
