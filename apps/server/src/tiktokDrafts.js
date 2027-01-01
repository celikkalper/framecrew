// Sends finished videos to the user's TikTok inbox as drafts, through TikTok's official Content Posting API with the user's own TikTok app.
// The office never posts there: the user opens the message in the TikTok app, adds the caption and posts.
//   <video>/autopost.json   the user approved this exact content for its time; the open office sends it then
//   <video>/posting.json    a draft that is on its way; keeps an interrupted one from arriving twice
//   <video>/draft.json      it is with TikTok: { publishId, status: 'processing'|'inbox', video (fingerprint), caption, sentAt }
//   <video>/posted.json     the user posted it (TikTok said so, or npm run videos -- posted)
// Only videos: TikTok takes pictures from a web address of a verified domain alone, so photo posts stay by hand.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, openAsBlob, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { finalVideo, nameFinalVideo } from './finalVideo.js';
import { openTikTok, TikTokError } from './tiktok.js';

const MINUTE = 60_000;
const DAY = 1440 * MINUTE;
const MB = 1024 * 1024;
/** A draft is ready a little before its time, so that the phone finds it when it rings. */
export const early = 10 * MINUTE;
/** A draft may come late, because nothing is public yet; after a day the user decides. */
const latest = DAY;
/** TikTok takes a file of up to 64 MB in one piece. Of a larger one the last piece also takes what is left over. */
const whole = 64 * MB;
const piece = 32 * MB;
const largest = 4096 * MB;
/** How long the office goes on asking whether a draft was posted. */
const watched = 7 * DAY;
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } };
const writeJson = (file, value, options) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, options);
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const isOut = (folder) => existsSync(path.join(folder, 'posted.json')) || readJson(path.join(folder, 'marked.json'))?.status === 'published';

/** What a folder would send, and the words the user pastes in the app. Throws a TikTokError with the reason when something is missing. */
export function readDraft(folder) {
  const publish = readJson(path.join(folder, 'publish.json'));
  if (!publish) throw new TikTokError('noText');
  const video = finalVideo(folder);
  const post = readJson(path.join(folder, 'post.json'));
  if (!video) throw new TikTokError(post && post.format !== 'reel-cover' ? 'photos' : 'noVideo');
  if (statSync(video).size > largest) throw new TikTokError('tooLarge');
  const own = publish.text && typeof publish.text === 'object' ? publish.text : { caption: publish.text };
  const written = String(publish.caption ?? own.caption ?? '').trim();
  if (!written) throw new TikTokError('noText');
  const tags = publish.hashtags ?? own.hashtags ?? [];
  const words = (Array.isArray(tags) ? tags : String(tags).split(/[\s,]+/)).map((tag) => `#${String(tag).trim().replace(/^#+/, '')}`).filter((tag) => tag.length > 1);
  const present = new Set((written.match(/#[\p{L}\p{N}_]+/gu) ?? []).map((tag) => tag.toLowerCase()));
  const missing = [...new Set(words)].filter((tag) => !present.has(tag.toLowerCase()));
  if (present.size + missing.length > 5) throw new TikTokError('hashtags');
  const caption = [written, missing.join(' ')].filter(Boolean).join('\n\n');
  if (caption.length > 4000) throw new TikTokError('longText');
  const aiLabel = publish.aiLabel ?? own.aiLabel;
  if (typeof aiLabel !== 'boolean') throw new TikTokError('aiLabel');
  return { video, caption, aiLabel, title: publish.title ?? path.basename(folder), at: publish.publishAt ?? null };
}

/** The file alone: another caption needs no new draft, because TikTok gets no caption. */
async function videoMark(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
/** Is this very video already with TikTok? One that TikTok turned down may be sent again. */
const arrived = (file, mark) => { const saved = readJson(file); return saved?.video === mark && !saved.problem; };
const approvalMark = (plan, video) => createHash('sha256').update(JSON.stringify([video, plan.caption, plan.aiLabel])).digest('hex');

/** How a file is cut: every piece but the last is equally large, and none is smaller than TikTok allows. */
export function pieces(size) {
  if (size <= whole) return { chunk: size, count: 1 };
  return { chunk: piece, count: Math.floor(size / piece) };
}

async function upload(url, file, { fetchImpl, wait }) {
  const size = statSync(file).size;
  const { chunk, count } = pieces(size);
  const blob = await openAsBlob(file);
  for (let at = 0; at < count; at += 1) {
    const [from, to] = [at * chunk, at === count - 1 ? size : (at + 1) * chunk];
    for (let tries = 1; ; tries += 1) {
      // No token here: the address itself is the permission, so it stands in no error message either.
      const response = await fetchImpl(url, { method: 'PUT', headers: { 'content-type': 'video/mp4', 'content-range': `bytes ${from}-${to - 1}/${size}` }, body: blob.slice(from, to, 'video/mp4'), signal: AbortSignal.timeout(20 * MINUTE) }).catch(() => null);
      if (response?.ok) break;
      if (response && response.status < 500 && response.status !== 429) throw new TikTokError('refused', `HTTP ${response.status}`);
      if (tries === 3) throw new TikTokError('offline', 'the upload broke off');
      await wait(tries * 5000);
    }
  }
}

/** Notes that the user has posted the draft. `id` comes only for a public post, and not always at once. */
function notePosted(folder, { account, id, now }) {
  const url = id && account.username ? `https://www.tiktok.com/@${account.username}/video/${id}` : null;
  writeJson(path.join(folder, 'posted.json'), { postedAt: new Date(now).toISOString(), ...(url ? { url } : {}), account: account.username ?? account.name, by: 'user' });
  for (const name of ['autopost.json', 'posting.json', 'draft.json']) rmSync(path.join(folder, name), { force: true });
  return url;
}

/**
 * Sends a video to the inbox of the channel's TikTok account. Returns { caption, aiLabel, title, account, state }:
 * state is 'inbox', 'processing' (TikTok is still at it; the office looks again) or 'posted'.
 */
export async function sendDraft(folder, { slug, open = openTikTok, fetchImpl = fetch, say = () => {}, wait = pause, now = Date.now, again = false }) {
  if (isOut(folder)) throw new TikTokError('already');
  const connection = open(slug);
  if (!connection) throw new TikTokError('notConnected');
  if (!connection.drafts) throw new TikTokError('noDrafts');
  nameFinalVideo(folder); // now, so that the open office does not rename it while it goes out
  const plan = readDraft(folder);
  const mark = await videoMark(plan.video);
  const { account } = connection;
  const [journal, draftFile] = [path.join(folder, 'posting.json'), path.join(folder, 'draft.json')];
  if (!again && arrived(draftFile, mark)) throw new TikTokError('inInbox');

  const statusOf = (publishId) => connection.post('post/publish/status/fetch', { publish_id: publishId });
  const finish = (publishId, state, id) => {
    if (state === 'posted') notePosted(folder, { account, id, now: now() });
    else {
      writeJson(draftFile, { publishId, status: state, video: mark, caption: plan.caption, aiLabel: plan.aiLabel, account: account.username ?? account.name, sentAt: new Date(now()).toISOString() });
      for (const file of [journal, path.join(folder, 'autopost.json')]) rmSync(file, { force: true });
    }
    return { caption: plan.caption, aiLabel: plan.aiLabel, title: plan.title, account, state };
  };

  const before = readJson(journal);
  if (before) {
    // What became of the earlier try? If it arrived, a second one would only fill the inbox.
    if (before.publishId && before.video === mark) {
      const seen = await statusOf(before.publishId).catch((error) => { if (error.reason === 'refused') return {}; throw error; });
      if (seen.status === 'SEND_TO_USER_INBOX') return finish(before.publishId, 'inbox');
      if (seen.status === 'PUBLISH_COMPLETE') return finish(before.publishId, 'posted', seen.postId);
    }
    if (now() - before.at < 30 * MINUTE) throw new TikTokError('running');
    rmSync(journal, { force: true });
  }
  try { writeJson(journal, { at: now(), video: mark }, { flag: 'wx' }); } catch (error) { throw error.code === 'EEXIST' ? new TikTokError('running') : error; }
  let sent = false;
  try {
    const size = statSync(plan.video).size;
    const { chunk, count } = pieces(size);
    const { publish_id: publishId, upload_url: url } = await connection.post('post/publish/inbox/video/init', { source_info: { source: 'FILE_UPLOAD', video_size: size, chunk_size: chunk, total_chunk_count: count } });
    if (!publishId || !/^https:\/\//.test(url ?? '')) throw new TikTokError('refused', 'no upload address');
    writeJson(journal, { at: now(), video: mark, publishId });
    say('uploading');
    await upload(url, plan.video, { fetchImpl, wait });
    sent = true;
    say('processing');
    for (let tries = 0; tries < 60; tries += 1) {
      const seen = await statusOf(publishId).catch((error) => { if (['offline', 'limit'].includes(error.reason)) return {}; throw error; });
      if (seen.status === 'SEND_TO_USER_INBOX') return finish(publishId, 'inbox');
      if (seen.status === 'PUBLISH_COMPLETE') return finish(publishId, 'posted', seen.postId);
      if (seen.status === 'FAILED') { sent = false; throw new TikTokError(failures[seen.fail_reason] ?? 'refused', seen.fail_reason ?? 'FAILED'); }
      await wait(5000);
    }
    return finish(publishId, 'processing');
  } catch (error) {
    // Uploaded, but the answer is missing: the journal stays and the next try asks TikTok first.
    if (!sent) rmSync(journal, { force: true });
    throw error;
  }
}
const failures = { file_format_check_failed: 'format', duration_check_failed: 'duration', frame_rate_check_failed: 'format', picture_size_check_failed: 'format', auth_removed: 'token', spam_risk_too_many_posts: 'limit', spam_risk_user_banned_from_posting: 'banned' };

/** The user has approved that this content goes to the inbox at its time. */
export async function approveDraft(folder, now = Date.now()) {
  if (isOut(folder)) throw new TikTokError('already');
  const plan = readDraft(folder);
  const time = new Date(plan.at ?? NaN).getTime();
  if (Number.isNaN(time)) throw new TikTokError('noDate');
  if (time < now) throw new TikTokError('past');
  const mark = await videoMark(plan.video);
  if (arrived(path.join(folder, 'draft.json'), mark)) throw new TikTokError('inInbox');
  writeJson(path.join(folder, 'autopost.json'), { approvedAt: new Date(now).toISOString(), fingerprint: approvalMark(plan, mark) });
  return plan;
}

export const withdrawDraft = (folder) => rmSync(path.join(folder, 'autopost.json'), { force: true });

/** Trying again a little later can help with these. */
const passing = ['offline', 'limit', 'running'];

/** Sends what was approved and is due. `folders` are { slug, dir } of TikTok videos. Runs in the open office. */
export async function sendDue(folders, { now = Date.now, tell = async () => {}, ...options } = {}) {
  let count = 0;
  for (const { slug, dir } of folders) {
    const file = path.join(dir, 'autopost.json');
    const saved = readJson(file);
    if (!saved || saved.problem || isOut(dir)) continue;
    const time = new Date(readJson(path.join(dir, 'publish.json'))?.publishAt ?? NaN).getTime();
    if (!(time - early <= now()) || (saved.next ?? 0) > now()) continue;
    const stop = async (reason) => { writeJson(file, { ...saved, problem: reason, problemAt: new Date(now()).toISOString() }); await tell({ slug, dir, reason }); };
    if (now() - time > latest) { await stop('late'); continue; }
    try {
      const plan = readDraft(dir);
      if (approvalMark(plan, await videoMark(plan.video)) !== saved.fingerprint) { await stop('changed'); continue; }
      const sent = await sendDraft(dir, { slug, now, ...options });
      count += 1;
      if (sent.state === 'inbox') await tell({ slug, dir, ...sent });
    } catch (error) {
      const tries = (saved.tries ?? 0) + 1;
      if (passing.includes(error.reason) && tries < 6) writeJson(file, { ...saved, tries, next: now() + tries * 5 * MINUTE }); else await stop(error.reason ?? error.message);
    }
  }
  return count;
}

/** Asks TikTok what became of the drafts: did they arrive, has the user posted them? Only reads at TikTok. Returns how many were posted. */
export async function lookAfterDrafts(folders, { open = openTikTok, now = Date.now, tell = async () => {} } = {}) {
  let count = 0;
  for (const { slug, dir } of folders) {
    const file = path.join(dir, 'draft.json');
    const saved = readJson(file);
    if (!saved?.publishId || isOut(dir) || now() - new Date(saved.sentAt).getTime() > watched) continue;
    const connection = open(slug);
    if (!connection?.drafts) continue;
    try {
      const seen = await connection.post('post/publish/status/fetch', { publish_id: saved.publishId });
      if (seen.status === 'PUBLISH_COMPLETE') { notePosted(dir, { account: connection.account, id: seen.postId, now: now() }); count += 1; }
      else if (seen.status === 'SEND_TO_USER_INBOX' && saved.status !== 'inbox') { writeJson(file, { ...saved, status: 'inbox' }); await tell({ slug, dir, state: 'inbox', caption: saved.caption, aiLabel: saved.aiLabel }); }
      else if (seen.status === 'FAILED' && !saved.problem) { const reason = failures[seen.fail_reason] ?? 'refused'; writeJson(file, { ...saved, problem: reason }); await tell({ slug, dir, reason }); }
    } catch { /* No internet or a dead connection: what is known stays. */ }
  }
  return count;
}
