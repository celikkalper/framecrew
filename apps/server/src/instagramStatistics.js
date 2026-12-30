// The numbers of the connected Instagram accounts, for the Statistics tab. Only reads from Meta.
// Kept in workspace/.office/statistics/instagram/<channel>.json: Meta forgets account numbers after 90 days and stories after one, the office does not.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { channelsDir, listChannels } from './channels.js';
import { listInstagram, openAccount } from './instagram.js';
import { byDate, collectAll, dayBefore, localDay, readStatistics, statisticsDir } from './statistics.js';
import { listTikTok } from './tiktok.js';
import { collectTikToks, readTikTok } from './tiktokStatistics.js';

/** How far back Meta tells an account's numbers. */
const history = 90;
/** Meta's numbers can come two days late, so the newest days are asked for again. */
const unsettled = 3;
const newest = 50;
const keptStories = 200;
const dayLength = 86_400_000;
const atOnce = 6;
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };

// A day of Instagram's numbers runs from midnight to midnight in California (checked against the interface in December 2026).
const california = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', dateStyle: 'short' });
const hourThere = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', hourCycle: 'h23' });
/** When a day starts, in seconds: 7 or 8 o'clock UTC. */
export const startOf = (day) => { const at = [7, 8].map((hour) => Date.parse(`${day}T0${hour}:00:00Z`)).find((time) => Number(hourThere.format(time)) === 0); return at / 1000; };
/** A stretch of whole days. Its end counts as a day of its own as soon as it touches one. */
const stretch = (first, last) => ({ since: String(startOf(first)), until: String(startOf(dayBefore(last, -1)) - 1) });

/** Some at a time, so that Meta is not flooded. */
async function each(list, work) {
  const waiting = [...list];
  await Promise.all(Array.from({ length: atOnce }, async () => { while (waiting.length) await work(waiting.shift()); }));
}
const valuesOf = ({ data = [] }) => Object.fromEntries(data.map((item) => [item.name, item.total_value?.value ?? item.values?.[0]?.value]).filter(([, value]) => typeof value === 'number'));
/** These end the whole reading; anything else concerns one day or one post. */
const stops = (error) => ['token', 'offline', 'limit'].includes(error.reason);
/** Meta gives a missing permission the same number as a story that too few people saw. */
const fewViewers = (error) => /viewers/i.test(error.message);

const dayMetrics = { views: 'views', reach: 'reach', interactions: 'total_interactions', visits: 'profile_views' };
const postMetrics = { views: 'views', reach: 'reach', saved: 'saved', shares: 'shares', interactions: 'total_interactions' };
const storyMetrics = { views: 'views', reach: 'reach', replies: 'replies', shares: 'shares' };
const named = (metrics, values) => Object.fromEntries(Object.entries(metrics).flatMap(([name, key]) => (values[key] === undefined ? [] : [[name, values[key]]])));
const firstLine = (caption) => String(caption ?? '').split('\n').map((line) => line.trim()).find(Boolean)?.slice(0, 120) ?? '';

async function readStories(account, saved, checkedAt) {
  const { data = [] } = await account.get(`${account.account.id}/stories`, { fields: 'id,timestamp,permalink,caption' });
  const stories = new Map((saved ?? []).map((story) => [story.id, story]));
  await each(data, async (item) => {
    const before = stories.get(item.id);
    const story = { ...before, id: item.id, url: item.permalink ?? null, publishedAt: item.timestamp ?? null, title: firstLine(item.caption) };
    try { Object.assign(story, named(storyMetrics, valuesOf(await account.get(`${item.id}/insights`, { metric: Object.values(storyMetrics).join(',') }))), { few: undefined, checkedAt }); }
    catch (error) { if (!fewViewers(error)) throw error; story.few = true; }
    stories.set(item.id, story);
  });
  return [...stories.values()].sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt))).slice(0, keptStories);
}

const fileOf = (dir, slug) => path.join(dir, 'instagram', `${slug}.json`);
const save = (file, value) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, `${JSON.stringify(value)}\n`); };

/** Asks Meta for one account and writes what it answers. Returns { channel, place, error? }. */
export async function collectAccount(slug, { dir = statisticsDir, now = () => new Date(), open = openAccount } = {}) {
  const result = { channel: slug, place: 'instagram' };
  const account = open(slug);
  if (!account) return { ...result, error: 'notConnected' };
  const { id, username } = account.account;
  const file = fileOf(dir, slug);
  const saved = readJson(file);
  // Another account was connected to this folder: its numbers do not continue the old ones.
  const before = saved?.accountId === id ? saved : null;
  const checkedAt = now().toISOString();
  let state = 'ok';
  let totals = null;
  let { days = [], reach = {}, stories = [], posts = [] } = before ?? {};
  const keep = () => save(file, { accountId: id, username, checkedAt, state, totals, snapshots: byDate(before?.snapshots, [{ date: localDay(now()), followers: totals.followers }]), days, reach, posts, stories });
  try {
    const profile = await account.get(id, { fields: 'followers_count,media_count' });
    totals = { followers: profile.followers_count ?? null, posts: profile.media_count ?? 0 };
    const last = dayBefore(california.format(now()), 1);
    const insights = (fields) => account.get(`${id}/insights`, { period: 'day', ...fields });

    /** Without the permission the followers and the posts still come. */
    const guarded = async (work) => { try { await work(); } catch (error) { if (error.reason !== 'permission') throw error; state = 'noPermission'; } };

    await guarded(async () => {
      const known = new Set(days.map((day) => day.date));
      const wanted = Array.from({ length: history }, (_, back) => dayBefore(last, back)).filter((day, back) => back < unsettled || !known.has(day));
      const read = [];
      try {
        await each(wanted, async (day) => {
          const values = named(dayMetrics, valuesOf(await insights({ metric: Object.values(dayMetrics).join(','), metric_type: 'total_value', ...stretch(day, day) })));
          if (Object.keys(values).length) read.push({ date: day, ...values });
        });
      } finally { days = byDate(days, read); }
      // Followers won: only the last 30 days, and nothing for an account with fewer than 100.
      const { data = [] } = await insights({ metric: 'follower_count', ...stretch(dayBefore(last, 28), last) }).catch((error) => { if (stops(error)) throw error; return {}; });
      const won = new Map((data[0]?.values ?? []).map((item) => [String(item.end_time).slice(0, 10), item.value]));
      days = days.map((day) => (won.has(day.date) ? { ...day, gained: won.get(day.date) } : day));
      // The same people come back on other days, so days cannot be added up. Meta counts at most 30 days together.
      const people = async (first, end) => valuesOf(await insights({ metric: 'reach', metric_type: 'total_value', ...stretch(first, end) })).reach ?? null;
      const counted = {};
      for (const length of [7, 28]) counted[length] = { now: await people(dayBefore(last, length - 1), last), before: await people(dayBefore(last, 2 * length - 1), dayBefore(last, length)) };
      reach = counted;
    });

    const { data: media = [] } = await account.get(`${id}/media`, { fields: 'id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count', limit: String(newest) });
    const old = new Map(posts.map((post) => [post.id, post]));
    const fresh = media.map((item) => ({
      ...old.get(item.id), id: item.id, title: firstLine(item.caption), url: item.permalink ?? null, publishedAt: item.timestamp ?? null,
      kind: item.media_product_type === 'REELS' ? 'reel' : item.media_type === 'CAROUSEL_ALBUM' ? 'carousel' : item.media_type === 'VIDEO' ? 'video' : 'image',
      likes: item.like_count ?? null, comments: item.comments_count ?? 0,
    }));
    if (state === 'ok') await guarded(() => each(fresh, async (post) => {
      // An older post hardly moves any more: once a week is enough.
      const age = now() - Date.parse(post.checkedAt ?? 0);
      if (post.checkedAt && now() - Date.parse(post.publishedAt) > 30 * dayLength && age < 7 * dayLength) return;
      const reel = post.kind === 'reel';
      try {
        const values = valuesOf(await account.get(`${post.id}/insights`, { metric: [...Object.values(postMetrics), ...(reel ? ['ig_reels_avg_watch_time'] : [])].join(',') }));
        // The average time comes in thousandths of a second.
        Object.assign(post, named(postMetrics, values), values.ig_reels_avg_watch_time === undefined ? {} : { seconds: Math.round(values.ig_reels_avg_watch_time / 100) / 10 }, { checkedAt });
      } catch (error) {
        // Meta has no numbers for posts from before the account became a professional one.
        if (stops(error) || error.reason === 'permission') throw error;
      }
    }));
    posts = fresh;
    if (state === 'ok') await guarded(async () => { stories = await readStories(account, stories, checkedAt); });

    keep();
    return { ...result, state };
  } catch (error) {
    // What came before it stopped is not asked for again.
    if (totals) keep();
    return { ...result, error: stops(error) && error.reason !== 'offline' ? error.reason : error.message };
  }
}

const ours = (root, connections) => { const here = new Set(listChannels(root).map((channel) => channel.slug)); return connections().filter(({ slug }) => here.has(slug)).map(({ slug }) => slug); };
export const collectAccounts = ({ root = channelsDir, connections = listInstagram, ...options } = {}) => Promise.all(ours(root, connections).map((slug) => collectAccount(slug, options)));

/** Stories are gone after a day, so the open office looks at them more often than at the rest. */
export async function collectStories({ root = channelsDir, connections = listInstagram, dir = statisticsDir, now = () => new Date(), open = openAccount } = {}) {
  for (const slug of ours(root, connections)) {
    const account = open(slug);
    const saved = readJson(fileOf(dir, slug));
    if (!account || saved?.state !== 'ok' || saved.accountId !== account.account.id) continue;
    try {
      const stories = await readStories(account, saved.stories, now().toISOString());
      // Read again: the full reading may have finished meanwhile.
      const current = readJson(fileOf(dir, slug));
      if (current?.accountId === saved.accountId) save(fileOf(dir, slug), { ...current, stories });
    } catch (error) { console.error(`The stories of ${slug} were not read: ${error.message}`); }
  }
}

/** YouTube, Instagram and TikTok, for the button and for the open office. */
export const collectEverything = async ({ root } = {}) => (await Promise.all([collectAll({ root }), collectAccounts({ root }), collectTikToks({ root })])).flat();

/** What the screen shows: the YouTube numbers of every channel, and those of its Instagram and TikTok accounts next to them. */
export function readEverything({ root = channelsDir, dir = statisticsDir, connections = listInstagram, tiktoks = listTikTok } = {}) {
  const connected = new Set(connections().map(({ slug }) => slug));
  const onTikTok = new Set(tiktoks().map(({ slug }) => slug));
  const profiles = new Map(listChannels(root).map((channel) => [channel.slug, channel]));
  return { channels: readStatistics({ root, dir }).channels.map((channel) => {
    const { slug } = channel;
    const { instagram: profile, youtube, platforms } = profiles.get(slug);
    const tiktok = readTikTok(slug, { dir, connected: onTikTok.has(slug), named: platforms.includes('tiktok') });
    const on = connected.has(slug);
    if (!on && !profile) return { ...channel, youtube, tiktok, instagram: null };
    const { accountId: _accountId, ...numbers } = readJson(fileOf(dir, slug)) ?? {};
    return { ...channel, youtube, tiktok, instagram: { connected: on, username: numbers.username ?? profile?.username ?? null, numbers: on && numbers.checkedAt ? numbers : null } };
  }) };
}
