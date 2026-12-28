// What a connected channel has already published, so that a new idea does not repeat an old video:
//   <channel>/published.json   every video of the channel with its title, what it is about (from its description), chapters and tags
//   <channel>/published.md     the same to read: for the planner, the trend analyst and the user
// Both are written by the office when it asks YouTube (youtubeStatus.js); nothing in them is read back from the user.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const oneLine = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
const chapterLine = /^\W{0,3}\(?((?:\d{1,2}:)?\d{1,2}:\d{2})\)?\W*\s*(.+)$/;
/** Lines that say nothing about the subject: links, hashtags, calls to subscribe, sources and notices. */
const noise = /https?:\/\/|www\.|^\W*#|\b(subscribe|abone ol|follow (me|us)|takip et|affiliate|copyright|telif|all rights reserved|business inquir|contact:|iletişim:|AI[- ](generated|assisted|voice)|yapay zek[aâ] (ile|kullan))/i;

/** The first sentences of a description that tell what the video is about, at most `limit` characters. */
export function aboutOf(description, limit = 420) {
  const kept = [];
  for (const raw of String(description ?? '').split(/\r?\n/)) {
    const line = oneLine(raw);
    if (!line || noise.test(line) || chapterLine.test(line)) continue;
    // A heading such as "Sources:" starts the part that is no longer about the video.
    if (/^\W*(sources|kaynaklar|kaynak|references|credits|music|müzik|links|bağlantılar|chapters|bölümler|timestamps|disclaimer|tags|etiketler)\b.{0,30}$/i.test(line)) { if (kept.length) break; continue; }
    kept.push(line);
    if (kept.join(' ').length >= limit) break;
  }
  const text = kept.join(' ');
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  return end > limit / 2 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:]$/, '')}…`;
}

export const chaptersOf = (description) => String(description ?? '').split(/\r?\n/).map((line) => chapterLine.exec(oneLine(line))?.[2]).filter(Boolean)
  .map((title) => title.replace(/^[-–—:|]\s*/, '').slice(0, 80)).filter((title) => !/^(intro|giriş|outro|kapanış)$/i.test(title)).slice(0, 25);

/** One video as YouTube describes it; `line` is what youtube-videos.json holds of it. */
export const publishedVideo = (item, { videoId, privacy, publishAt, publishedAt, title, short }) => ({
  videoId, title: oneLine(title), short, privacy, ...(publishedAt ?? publishAt ? { date: publishedAt ?? publishAt } : {}),
  about: aboutOf(item.snippet?.description), chapters: chaptersOf(item.snippet?.description), tags: (item.snippet?.tags ?? []).slice(0, 15),
});

const plain = (text) => text.replace(/([\\`*_[\]<>])/g, '\\$1');
function note(videos) {
  const state = ({ privacy, date }) => [date?.slice(0, 10), privacy === 'public' ? null : privacy === 'unlisted' ? 'unlisted' : date ? 'scheduled' : 'private'].filter(Boolean).join(', ');
  const part = (title, list) => (list.length ? ['', `## ${title} (${list.length})`, '', ...list.flatMap((video) => [
    `- **${plain(video.title)}** (${state(video)}) https://youtu.be/${video.videoId}`,
    ...(video.about ? [`  - About: ${plain(video.about)}`] : []),
    ...(video.chapters.length ? [`  - Chapters: ${plain(video.chapters.join(' · '))}`] : []),
    ...(!video.about && !video.chapters.length && video.tags.length ? [`  - Tags: ${plain(video.tags.join(', '))}`] : []),
  ])] : []);
  return ['# Published videos', '', '_Everything on this channel, newest first, from YouTube. Written by FrameCrew; changes made here are lost. Do not propose these subjects again._',
    ...part('Long videos', videos.filter((video) => !video.short)), ...part('Shorts', videos.filter((video) => video.short)), ''].join('\n');
}

/** Writes both files, and only when something in them is new: they are also kept in the user's vault. */
export function writePublished(channelDir, videos) {
  for (const [name, text] of [['published.json', `${JSON.stringify(videos, null, 1)}\n`], ['published.md', note(videos)]]) {
    const file = path.join(channelDir, name);
    if (!existsSync(file) || readFileSync(file, 'utf8') !== text) writeFileSync(file, text);
  }
}

export function readPublished(channelDir) {
  const videos = readJson(path.join(channelDir, 'published.json'));
  return Array.isArray(videos) ? videos.filter((video) => typeof video?.title === 'string') : null;
}

const small = new Set('the and for you your with that this what why how when who are was were will not but from into out its their there have has had can does did one two all most more than about really actually ever every just like video shorts bir ve ile için neden nasıl niye bu şu ama gibi kadar daha çok olan ne kim mi mı mu mü değil her en'.split(' '));
/** Words cut to their beginning, so that "hotels" and "hotel", "otelde" and "otel" count as one. */
const wordsOf = (text) => new Set(String(text ?? '').toLocaleLowerCase('en').normalize('NFKD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2 && !small.has(word)).map((word) => word.slice(0, word.length > 5 ? 5 : 4)));

/**
 * The videos nearest to an idea by their words: [{ video, score }], best first; 1 means that every telling word is in the title.
 * Words that are in many videos of the channel count little. It does not see the same subject in other words: a reader has to.
 */
export function nearest(idea, videos, { count = 3, least = 0.25 } = {}) {
  const read = videos.map((video) => ({ video, title: wordsOf(video.title), rest: wordsOf([video.about, ...(video.chapters ?? []), ...(video.tags ?? [])].join(' ')) }));
  const weight = (word) => Math.log(1 + (videos.length + 1) / (1 + read.filter(({ title, rest }) => title.has(word) || rest.has(word)).length));
  const wanted = [...wordsOf(idea)].map((word) => [word, weight(word)]);
  const all = wanted.reduce((sum, [, value]) => sum + value, 0);
  if (!all) return [];
  return read.map(({ video, title, rest }) => ({ video, score: wanted.reduce((sum, [word, value]) => sum + (title.has(word) ? value : rest.has(word) ? value / 2 : 0), 0) / all }))
    .filter(({ score }) => score >= least).sort((a, b) => b.score - a.score).slice(0, count);
}
