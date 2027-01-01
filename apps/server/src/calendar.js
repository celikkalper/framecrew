// The calendar of all channels of this office: every video with its publish time and state, planned ideas, free days and what needs a look.
// Read from the channel folders each time it is asked for; only markVideo and removeIdea change a file, when the user says so.
//   <channel>/planned.json              ideas with a date: [{ "date": "2027-01-02", "title": "...", "time"?: "17:00", "video"?: "<folder under videos/>", "short"?: true, "platform"?: "instagram"|"tiktok" }]
//   <channel>/schedule.json             the weekly rhythm (days, time, time zone)
//   <video>/publish.json, upload.json   the planned publish time and the upload
//   <video>/youtube-status.json         what YouTube said at the last refresh (youtubeStatus.js)
//   <post>/autopost.json                 the open office posts it to Instagram at its time (npm run instagram -- queue), or sends it to TikTok as a draft (npm run tiktok -- queue)
//   <video>/draft.json                  a TikTok video that lies in the user's TikTok inbox and waits to be posted there (tiktokDrafts.js)
//   <video>/posted.json                 an Instagram or TikTok video that was posted (npm run videos -- posted)
//   <video>/marked.json                 what the user said about a video, until YouTube gives a newer answer: { "status": "scheduled"|"published", "url"?, "markedAt" };
//                                       an idea without a folder has the same as "mark" in planned.json
//   <post>/post.json, output/01.jpg     an Instagram or TikTok post drawn by the office (npm run post); `format` says carousel, image, story or reel
//   <channel>/youtube-videos.json       the channel's newest uploads, also those made outside the office (youtubeStatus.js); one that has
//                                       no folder here (made elsewhere, or its folder was removed) stands in the calendar by itself
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { channelName, channelsDir } from './channels.js';
import { finalVideo } from './finalVideo.js';
import { findVideo, isPost, platformFolders, socialFolders, videoFolders } from './videoFolders.js';
import { nextSlots, normalizeSchedule, zonedInstant } from './schedule.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } };
const folders = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((entry) => entry.name).sort() : []);
/** Where a video or post lies in its channel folder. */
export const videoPath = (name) => (isPost(name) ? name : `videos/${name}`);
const postFormats = ['carousel', 'image', 'story', 'reel'];
const words = (slug) => slug.replace(/[-_]+/g, ' ').trim().replace(/^\p{L}/u, (letter) => letter.toUpperCase());
const iso = (value) => { const time = new Date(value ?? NaN).getTime(); return Number.isFinite(time) ? new Date(time).toISOString() : null; };
const sameTitle = (a, b) => a.trim().toLocaleLowerCase('en') === b.trim().toLocaleLowerCase('en');

function readSchedule(dir) {
  const raw = readJson(path.join(dir, 'schedule.json'));
  try { return raw ? normalizeSchedule(raw) : null; } catch { return null; }
}

const markable = ['scheduled', 'published'];
const readMark = (value) => (markable.includes(value?.status) ? { status: value.status, url: /^https:\/\//.test(value.url ?? '') ? value.url : null, markedAt: iso(value.markedAt) } : null);

/** YouTube's word that a video is out is final, and so is any answer newer than the mark; an older one may be out of date. */
const markCounts = (mark, seen) => Boolean(mark) && (!seen || ((seen.missing || seen.privacy === 'private') && Boolean(mark.markedAt) && new Date(mark.markedAt) > new Date(seen.checkedAt ?? 0)));

/** What the user said stands: a video "that goes public by itself" is public once its time has come. */
function markedState(mark, wanted, now) {
  const over = wanted && new Date(wanted).getTime() <= now;
  if (mark.status === 'published' || over) return { status: 'published', at: over ? wanted : mark.markedAt ?? wanted };
  return wanted ? { status: 'scheduled', at: wanted } : { status: 'uploaded', at: null };
}

/** Titles are compared without hashtags, signs and capitals, because they are often touched up while uploading. */
const plainTitle = (title) => title.normalize('NFKC').replace(/#[\p{L}\p{N}_]+/gu, ' ').toLocaleLowerCase('en').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const videoIdOf = (url) => /(?:youtu\.be\/|[?&]v=|\/shorts\/|\/video\/|\/live\/)([\w-]{11})/.exec(url ?? '')?.[1] ?? null;

/** The first lines of what was written about a video. Its folder may be named quite differently from its title. */
function notesOf(dir) {
  return ['publish.md', 'script.md'].flatMap((name) => {
    try { return readFileSync(path.join(dir, name), 'utf8').split(/\r?\n/, 40).map((line) => ` ${plainTitle(line)} `); } catch { return []; }
  });
}
/** The one title that stands in the notes; none when several do, for then nobody knows which is meant. Short titles are too easily met by chance. */
function named(notes, list) {
  const found = list.filter(({ title }) => { const plain = plainTitle(title); return plain.length >= 20 && notes.some((line) => line.includes(` ${plain} `)); });
  return found.length === 1 ? found[0] : null;
}

/** Finds videos that were uploaded outside the office among the channel's uploads, by link or else by title; each is given out once. */
function uploadFinder(dir) {
  const uploads = readJson(path.join(dir, 'youtube-videos.json'));
  const checkedAt = uploads?.checkedAt ?? null;
  const all = new Map((Array.isArray(uploads?.videos) ? uploads.videos : []).filter((video) => typeof video?.videoId === 'string' && typeof video.title === 'string').map((video) => [video.videoId, { checkedAt, ...video }]));
  const free = new Map(all);
  return {
    take: (id) => free.delete(id),
    listed: (id) => all.get(id) ?? null,
    left: () => [...free.values()],
    findNamed({ notes, kind }) {
      if (['instagram', 'tiktok'].includes(kind)) return null;
      const found = named(notes, [...free.values()].filter((video) => Boolean(video.short) === (kind === 'shorts')));
      if (found) free.delete(found.videoId);
      return found;
    },
    find({ title, kind, url }) {
      if (['instagram', 'tiktok'].includes(kind)) return null;
      const wanted = plainTitle(title);
      const same = wanted ? [...free.values()].filter((video) => plainTitle(video.title) === wanted) : [];
      const found = free.get(videoIdOf(url)) ?? (same.length > 1 ? same.find((video) => video.short === (kind === 'shorts')) : same[0]);
      if (!found) return null;
      free.delete(found.videoId);
      return found;
    },
  };
}
const linksOf = (videoId) => ({ url: `https://youtu.be/${videoId}`, studio: `https://studio.youtube.com/video/${videoId}/edit` });

/** The entries of planned.json that can be used; broken ones are named, so whoever wrote them can mend them. */
export function readPlanned(dir) {
  const raw = readJson(path.join(dir, 'planned.json'));
  const valid = [];
  const broken = [];
  for (const entry of Array.isArray(raw) ? raw : []) {
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(entry?.date ?? '');
    const real = day && new Date(`${entry.date}T00:00:00Z`).toISOString().slice(0, 10) === entry.date;
    if (!real || typeof entry.title !== 'string' || !entry.title.trim()) { broken.push(entry); continue; }
    valid.push({ date: entry.date, title: entry.title.trim().slice(0, 160), time: /^([01]?\d|2[0-3]):[0-5]\d$/.test(entry.time ?? '') ? entry.time : null, video: typeof entry.video === 'string' ? entry.video : null, kind: platformFolders.includes(entry.platform) ? entry.platform : entry.short === true ? 'shorts' : 'long', mark: readMark(entry.mark) });
  }
  return { valid, broken };
}

/** State and time of one video. YouTube's own answer counts more than what the office once wrote. */
export function videoState({ publish, upload, youtube, posted, mark, rendered, scripted, undrawn }, now) {
  const wanted = iso(publish?.publishAt);
  if (posted) return { status: 'published', at: iso(posted.postedAt) ?? wanted };
  if (upload) {
    const seen = youtube && youtube.videoId === upload.videoId ? youtube : null;
    if (markCounts(mark, seen)) return markedState(mark, iso(seen?.publishAt) ?? wanted, now);
    if (seen?.missing) return { status: 'missing', at: wanted };
    if (seen && seen.privacy !== 'private') return { status: seen.privacy === 'unlisted' ? 'unlisted' : 'published', at: iso(seen.publishedAt) ?? wanted };
    // Changed in Studio after the last look? Only a new refresh can tell; until its time comes, the last answer stands.
    const at = seen ? iso(seen.publishAt) : wanted;
    if (at) return new Date(at).getTime() > now ? { status: 'scheduled', at } : { status: 'unconfirmed', at };
    if (seen && wanted && new Date(wanted).getTime() <= now) return { status: 'notPublic', at: wanted };
    return { status: 'uploaded', at: null };
  }
  if (mark) return markedState(mark, wanted, now);
  return { status: (publish && !undrawn) || rendered ? 'ready' : scripted ? 'production' : 'idea', at: wanted };
}

const titleOf = (publish) => (typeof publish?.title === 'string' && publish.title.trim()) || null;

function readVideo(slug, { dir, name, kind, elsewhere, guessed }, now, uploads) {
  const file = (...parts) => path.join(dir, ...parts);
  const publish = readJson(file('publish.json'));
  const own = readJson(file('upload.json'));
  const mark = readMark(readJson(file('marked.json')));
  const posted = readJson(file('posted.json'));
  const auto = ['instagram', 'tiktok'].includes(kind) && !posted ? readJson(file('autopost.json')) : null;
  const draft = kind === 'tiktok' && !posted && !auto ? readJson(file('draft.json')) : null;
  const title = titleOf(publish) || (guessed && elsewhere.title) || words(path.basename(name));
  const upload = own ?? (elsewhere ? { videoId: elsewhere.videoId, ...linksOf(elsewhere.videoId) } : null);
  const answer = own ? readJson(file('youtube-status.json')) : elsewhere;
  // "Not found" cannot be true of a video that stands in YouTube's own list of the channel.
  const youtube = (answer?.missing && uploads.listed(own?.videoId)) || answer;
  const seen = Boolean(upload && youtube && youtube.videoId === upload.videoId);
  const drawn = existsSync(file('output', '01.jpg'));
  const post = readJson(file('post.json'));
  // A TikTok video needs no word for it; only its photo posts do.
  const format = kind === 'tiktok' ? ['carousel', 'image'].find((item) => item === (post?.format ?? publish?.format)) ?? null : kind !== 'instagram' ? null : post?.format === 'reel-cover' ? 'reel' : postFormats.find((item) => item === (post?.format ?? publish?.format)) ?? 'reel';
  const finished = finalVideo(dir) !== null;
  const state = videoState({ publish, upload, youtube, posted, mark, rendered: finished || (drawn && format !== null && format !== 'reel'), scripted: existsSync(file('script.md')) || Boolean(post), undrawn: Boolean(post) && !drawn && !finished }, now);
  // Approved for its time: the office posts it, or could not and says why.
  if (auto && !mark && state.at) state.status = auto.problem ? 'notPosted' : 'scheduled';
  // With TikTok, and not public before the user posts it there.
  if (draft && !mark) state.status = draft.problem ? 'notPosted' : 'inbox';
  const cover = [publish?.thumbnail, 'covers/cover-1.png', 'output/01.jpg'].find((item) => typeof item === 'string' && !item.includes('..') && existsSync(file(item)));
  return {
    id: `${slug}/${name}`, channel: slug, video: name, title: title.slice(0, 160),
    ...state, ...(guessed ? { guessed: true } : {}), ...(auto && !mark ? { auto: true, ...(auto.problem ? { reason: String(auto.problem).slice(0, 60) } : {}) } : {}),
    ...(draft && !mark ? { caption: String(draft.caption ?? '').slice(0, 4000), aiLabel: draft.aiLabel === true, ...(draft.problem ? { reason: String(draft.problem).slice(0, 60) } : {}) } : {}),
    kind, ...(format ? { format } : {}), short: kind !== 'long', seen, marked: !posted && markCounts(mark, seen ? youtube : null) ? mark.status : null,
    url: upload?.url ?? posted?.url ?? mark?.url ?? null, studio: upload?.studio ?? null,
    cover: cover ? `${slug}/${videoPath(name)}/${cover}` : null,
    views: Number.isFinite(youtube?.views) ? youtube.views : null, checkedAt: youtube?.checkedAt ?? null,
  };
}

function readChannel(root, slug, { now, days, zone, signedIn }) {
  const dir = path.join(root, slug);
  const schedule = readSchedule(dir);
  const channel = { slug, name: channelName(dir), logo: existsSync(path.join(dir, 'brand', 'logo.png')) ? `${slug}/brand/logo.png` : null, connected: signedIn ? signedIn.has(slug) : existsSync(path.join(dir, 'youtube.json')), schedule };
  // The sign-in does not travel with the folder: on another computer the channel was connected once and is not now.
  if (!channel.connected && existsSync(path.join(dir, 'youtube.json'))) channel.reconnect = true;
  const uploads = uploadFinder(dir);
  const folders = videoFolders(dir);
  for (const video of folders) uploads.take(readJson(path.join(video.dir, 'upload.json'))?.videoId);
  // Uploaded by hand: YouTube's list of the channel knows it. Clear cases first, then the folders whose title only stands in their notes.
  const open = folders.filter((video) => !readJson(path.join(video.dir, 'upload.json'))).map((video) => ({ video, title: titleOf(readJson(path.join(video.dir, 'publish.json'))) }));
  for (const { video, title } of open) video.elsewhere = uploads.find({ title: title ?? words(path.basename(video.name)), kind: video.kind, url: readMark(readJson(path.join(video.dir, 'marked.json')))?.url });
  const notes = new Map();
  for (const { video, title } of open) {
    if (video.elsewhere || title) continue;
    notes.set(video.name, notesOf(video.dir));
    video.elsewhere = uploads.findNamed({ notes: notes.get(video.name), kind: video.kind });
    video.guessed = Boolean(video.elsewhere);
  }
  const items = folders.map((video) => readVideo(slug, video, now, uploads));
  // A profile that lives on Instagram or TikTok alone needs no weekly rhythm for long videos.
  if (socialFolders.some((social) => existsSync(path.join(dir, social, 'profile.md'))) && !channel.connected && !items.some((item) => item.kind === 'long')) channel.socialOnly = true;
  const plans = readPlanned(dir).valid;
  const inNotes = (item, plan) => (notes.has(item.video) && !item.guessed && item.kind === plan.kind && named(notes.get(item.video), plans.filter(({ kind }) => kind === plan.kind)) === plan);
  for (const plan of plans) {
    // Instagram and TikTok may have days and a time of their own.
    const rhythm = (socialFolders.includes(plan.kind) && readSchedule(path.join(dir, plan.kind))) || schedule;
    const [year, month, day] = plan.date.split('-').map(Number);
    const [hour, minute] = (plan.time ?? rhythm?.time ?? '12:00').split(':').map(Number);
    const at = zonedInstant(year, month, day, hour, minute, rhythm?.timezone ?? zone).toISOString();
    const made = plan.video ? findVideo(items.filter((item) => item.video).map((item) => ({ name: item.video, item })), plan.video)?.item : items.find((item) => sameTitle(item.title, plan.title) && (plan.kind === 'long' || item.kind === plan.kind)) ?? items.find((item) => item.video && inNotes(item, plan));
    // The video exists: its own time counts, the plan only fills the gap.
    if (made) {
      if (inNotes(made, plan)) made.title = plan.title;
      if (plan.mark && !made.marked && ['idea', 'production', 'ready'].includes(made.status)) Object.assign(made, markedState(plan.mark, made.at ?? at, now), { marked: plan.mark.status, url: made.url ?? plan.mark.url });
      if (!made.at && !['uploaded', 'missing'].includes(made.status)) Object.assign(made, { at, tentative: true });
      continue;
    }
    const found = uploads.find({ title: plan.title, kind: plan.kind, url: plan.mark?.url });
    const state = found ? videoState({ upload: found, youtube: found, mark: plan.mark, publish: { publishAt: at } }, now) : plan.mark ? markedState(plan.mark, at, now) : { status: 'idea', at, tentative: true };
    items.push({ id: `${slug}/plan/${plan.date}/${plan.title}`, channel: slug, video: null, title: plan.title, ...state, kind: plan.kind, short: plan.kind !== 'long', seen: Boolean(found), marked: markCounts(plan.mark, found) ? plan.mark.status : null, url: plan.mark?.url ?? null, studio: null, ...(found ? linksOf(found.videoId) : {}), cover: null, views: Number.isFinite(found?.views) ? found.views : null, checkedAt: found?.checkedAt ?? null });
  }
  for (const video of uploads.left()) {
    const mark = readMark(video.mark);
    const state = videoState({ upload: video, youtube: video, mark }, now);
    // A private one without a date says nothing about a day.
    if (!state.at) continue;
    items.push({ id: `${slug}/youtube/${video.videoId}`, channel: slug, video: null, title: video.title.slice(0, 160), ...state, kind: video.short ? 'shorts' : 'long', short: Boolean(video.short), seen: true, marked: markCounts(mark, video) ? mark.status : null, ...linksOf(video.videoId), cover: null, views: Number.isFinite(video.views) ? video.views : null, checkedAt: video.checkedAt });
  }
  const long = items.filter((item) => item.at && !item.short);
  const slots = !schedule ? [] : nextSlots(schedule, { from: new Date(now), count: days, taken: long.map((item) => item.at) }).slots
    .filter((slot) => slot.getTime() <= now + days * DAY).map((slot) => ({ channel: slug, at: slot.toISOString() }));
  return { channel, items, slots };
}

/** What the user should look at, most urgent first. */
export function attention(channels, items, slots, now) {
  const list = [];
  const add = (kind, item, extra = {}) => list.push({ kind, channel: item.channel ?? item.slug, ...(item.title ? { id: item.id, title: item.title } : {}), ...(item.at ? { at: item.at } : {}), ...extra });
  const time = (item) => new Date(item.at).getTime();
  for (const item of items) if (item.status === 'missing' || item.status === 'notPublic' || item.status === 'notPosted') add(item.status, item, item.reason ? { reason: item.reason } : {});
  for (const item of items) if (item.status === 'inbox') add('inbox', item);
  for (const item of items) {
    if (!item.at || !['idea', 'production', 'ready'].includes(item.status)) continue;
    if (time(item) <= now) add('overdue', item);
    else if (time(item) <= now + 3 * DAY) add('soon', item, { status: item.status });
  }
  const dated = items.filter((item) => item.at && !item.short).sort((a, b) => time(a) - time(b));
  for (const { slug } of channels) {
    const own = dated.filter((item) => item.channel === slug && time(item) > now);
    own.forEach((item, index) => { const next = own[index + 1]; if (next && time(next) - time(item) < 12 * HOUR) add('clash', item, { other: next.title }); });
  }
  for (const item of items) if (!item.at && ['ready', 'uploaded'].includes(item.status)) add('noDate', item);
  for (const channel of channels) if (channel.reconnect) add('reconnect', { slug: channel.slug });
  for (const channel of channels) {
    const count = items.filter((item) => item.channel === channel.slug && item.status === 'unconfirmed').length;
    if (count) add('unconfirmed', { slug: channel.slug }, { count, connected: channel.connected });
  }
  for (const { slug, schedule } of channels) {
    const slot = slots.find((item) => item.channel === slug);
    if (slot && new Date(slot.at).getTime() <= now + 14 * DAY) add('emptySlot', slot);
    if (!schedule && !channels.find((channel) => channel.slug === slug).socialOnly) add('noRhythm', { slug });
  }
  return list;
}

/** `signedIn`: the channels whose YouTube sign-in is on this computer; without it the channel folder's own word counts. */
export function readCalendar(root = channelsDir, { now = Date.now(), days = 60, zone = Intl.DateTimeFormat().resolvedOptions().timeZone, signedIn = null } = {}) {
  const all = folders(root).map((slug) => readChannel(root, slug, { now, days, zone, signedIn }));
  const channels = all.map(({ channel }) => channel).sort((a, b) => a.name.localeCompare(b.name));
  const items = all.flatMap((entry) => entry.items).sort((a, b) => String(a.at ?? 'z').localeCompare(String(b.at ?? 'z')));
  const slots = all.flatMap((entry) => entry.slots).sort((a, b) => a.at.localeCompare(b.at));
  return { channels, items, slots, attention: attention(channels, items, slots, now) };
}

/**
 * The user says how a video stands: "scheduled" (it goes public by itself at its time), "published", or null to take it back.
 * Returns false when there is no such video or YouTube itself has said that it is out.
 */
export function markVideo(root, id, { status = null, url = null } = {}, now = new Date()) {
  if (status !== null && !markable.includes(status)) return false;
  const item = readCalendar(root).items.find((entry) => entry.id === id);
  if (!item || (item.seen && !item.marked && ['published', 'unlisted'].includes(item.status))) return false;
  const mark = status ? { status, ...(/^https:\/\/\S+$/.test(url ?? '') ? { url } : {}), markedAt: now.toISOString() } : null;
  const dir = path.join(root, item.channel);
  if (id.startsWith(`${item.channel}/youtube/`)) {
    // No folder and no plan: the mark stays with its line in YouTube's list until YouTube answers again.
    const listFile = path.join(dir, 'youtube-videos.json');
    const list = readJson(listFile);
    for (const video of list.videos) if (`${item.channel}/youtube/${video?.videoId}` === id) { delete video.mark; if (mark) video.mark = mark; }
    writeFileSync(listFile, `${JSON.stringify(list, null, 2)}\n`);
    return true;
  }
  const planFile = path.join(dir, 'planned.json');
  const plan = readJson(planFile);
  // An idea has no folder; a video that took an idea over may still have the mark there.
  const own = Array.isArray(plan) ? plan.filter((entry) => (item.video ? entry?.mark && (findVideo([{ name: item.video }], entry.video) || (typeof entry.title === 'string' && sameTitle(entry.title, item.title))) : `${item.channel}/plan/${entry?.date}/${String(entry?.title ?? '').trim().slice(0, 160)}` === id)) : [];
  if (own.length && (!item.video || !mark)) {
    for (const entry of own) { delete entry.mark; if (mark) entry.mark = mark; }
    writeFileSync(planFile, `${JSON.stringify(plan, null, 2)}\n`);
  }
  if (item.video) {
    const file = path.join(dir, videoPath(item.video), 'marked.json');
    if (mark) writeFileSync(file, `${JSON.stringify(mark, null, 2)}\n`); else rmSync(file, { force: true });
  }
  return true;
}

/** Still only an idea, and its day is over: nothing was made for it, so the user may take it off the calendar. */
const expiredIdea = (item, now) => item?.status === 'idea' && Boolean(item.at) && new Date(item.at).getTime() <= now;

/**
 * The user takes an idea off the calendar whose day has passed: its entry in planned.json goes, a folder that was begun for it stays as it is.
 * Returns false when there is no such idea or something was already made for it.
 */
export function removeIdea(root, id, now = Date.now()) {
  const item = readCalendar(root, { now }).items.find((entry) => entry.id === id && expiredIdea(entry, now));
  if (!item) return false;
  const file = path.join(root, item.channel, 'planned.json');
  const plan = readJson(file);
  if (!Array.isArray(plan)) return false;
  const kindOf = (entry) => (platformFolders.includes(entry.platform) ? entry.platform : entry.short === true ? 'shorts' : 'long');
  const own = (entry) => {
    if (typeof entry?.title !== 'string') return false;
    if (!item.video) return kindOf(entry) === item.kind && `${item.channel}/plan/${entry.date}/${entry.title.trim().slice(0, 160)}` === id;
    return entry.video ? Boolean(findVideo([{ name: item.video }], entry.video)) : sameTitle(entry.title, item.title) && ['long', item.kind].includes(kindOf(entry));
  };
  const kept = plan.filter((entry) => !own(entry));
  if (kept.length === plan.length) return false;
  writeFileSync(file, `${JSON.stringify(kept, null, 2)}\n`);
  return true;
}
