// The opening of a video: the scriptwriter writes three, the user picks one on the script card, and later the channel's own numbers
// tell which kind held its viewers.
//   <video>/openings.json    { "options": [{ "id", "type", "text", "reason" }], "chosen": "<id>", "type": "<type>" }
//                            the text of the first option stands in script.md until another is chosen; an older video has only its "type"
//   <channel>/openings.md    what the numbers say so far, for the scriptwriter and the user
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { channelData } from './channelData.js';
import { videoFolders } from './videoFolders.js';

export const openingTypes = {
  question: { tr: 'Soru', en: 'Question' },
  claim: { tr: 'Cesur iddia', en: 'Bold claim' },
  scene: { tr: 'Olayın ortası', en: 'In the middle of it' },
  number: { tr: 'Çarpıcı sayı', en: 'Striking number' },
  contradiction: { tr: 'Çelişki', en: 'Contradiction' },
  mystery: { tr: 'Gizem', en: 'Mystery' },
  comparison: { tr: 'Karşılaştırma', en: 'Comparison' },
  person: { tr: 'Bir kişi', en: 'One person' },
};
const known = (type) => Object.hasOwn(openingTypes, type ?? '');
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } };
const fileOf = (dir) => path.join(dir, 'openings.json');
const save = (dir, value) => writeFileSync(fileOf(dir), `${JSON.stringify(value, null, 2)}\n`);

/** { options, chosen, type } of a video, or null. Options that cannot be shown are left out. */
export function readOpenings(dir) {
  const raw = readJson(fileOf(dir));
  if (!raw || typeof raw !== 'object') return null;
  const ids = new Set();
  const options = (Array.isArray(raw.options) ? raw.options : []).filter((item) => {
    const good = typeof item?.id === 'string' && item.id && !ids.has(item.id) && known(item.type) && typeof item.text === 'string' && item.text.trim();
    if (good) ids.add(item.id);
    return good;
  }).slice(0, 4);
  return { options, chosen: ids.has(raw.chosen) ? raw.chosen : null, type: known(raw.type) ? raw.type : null };
}

/** What the script card offers; the one that stands in the script comes first. Null when there is nothing to choose. */
export function openingChoices(dir, language) {
  const { options, chosen } = readOpenings(dir) ?? { options: [] };
  if (options.length < 2) return null;
  const first = chosen ?? options[0].id;
  return [...options].sort((a, b) => Number(b.id === first) - Number(a.id === first))
    .map(({ id, type, text, reason }) => ({ id, title: openingTypes[type][language === 'en' ? 'en' : 'tr'], reason: `“${text.trim().slice(0, 600)}”${reason ? `\n${String(reason).trim().slice(0, 300)}` : ''}` }));
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Finds the words in the script, however its lines are broken. */
const inScript = (text) => new RegExp(text.trim().split(/\s+/).map(escape).join('\\s+'));

/** Puts the chosen opening into script.md. Returns 'same', 'changed', or 'byHand' when the old one does not stand there word for word. */
export function chooseOpening(dir, id) {
  const raw = readJson(fileOf(dir));
  const { options = [], chosen } = readOpenings(dir) ?? {};
  const option = options.find((item) => item.id === id);
  if (!option) return null;
  const before = options.find((item) => item.id === chosen) ?? options[0];
  let result = 'same';
  if (option !== before) {
    const file = path.join(dir, 'script.md');
    const script = existsSync(file) ? readFileSync(file, 'utf8') : '';
    const place = inScript(before.text);
    result = place.test(script) ? 'changed' : 'byHand';
    if (result === 'changed') writeFileSync(file, script.replace(place, () => option.text.trim()));
  }
  save(dir, { ...raw, chosen: id, type: option.type, chosenAt: new Date().toISOString() });
  return result;
}

/** Writes down the kind of opening of a video that was made before there was a choice. */
export function noteOpening(dir, type) {
  if (!known(type)) return false;
  save(dir, { ...readJson(fileOf(dir)), type });
  return true;
}

/** The kinds of opening in the last `count` videos of the same kind, newest first. */
export function lastOpenings(channelDir, dir, count = 3) {
  const all = videoFolders(channelDir);
  const own = all.find((video) => path.resolve(video.dir) === path.resolve(dir));
  const when = (video) => Date.parse(readJson(fileOf(video.dir))?.chosenAt ?? readJson(path.join(video.dir, 'upload.json'))?.uploadedAt ?? '') || 0;
  return all.filter((video) => video !== own && video.kind === own?.kind && readOpenings(video.dir)?.type)
    .sort((a, b) => when(b) - when(a)).slice(0, count).map((video) => ({ name: video.name, type: readOpenings(video.dir).type }));
}

/** What is wrong with the three openings before the user sees them: a list of codes, empty when all is well. */
export function checkOpenings(channelDir, dir) {
  const { options, chosen } = readOpenings(dir) ?? { options: [] };
  if (options.length !== 3) return ['count'];
  const script = existsSync(path.join(dir, 'script.md')) ? readFileSync(path.join(dir, 'script.md'), 'utf8') : '';
  const used = new Set(lastOpenings(channelDir, dir).map(({ type }) => type));
  return [
    ...(new Set(options.map(({ type }) => type)).size < 3 ? ['sameType'] : []),
    ...(inScript((options.find(({ id }) => id === chosen) ?? options[0]).text).test(script) ? [] : ['notInScript']),
    ...(options.some(({ type }) => used.has(type)) ? ['usedLately'] : []),
  ];
}

// --- What the numbers say ---

const youtubeId = (url) => /(?:youtu\.be\/|[?&]v=|\/shorts\/)([\w-]{11})/.exec(url ?? '')?.[1];
const postCode = (url) => /\/(?:reels?|p|video)\/([\w-]+)/.exec(url ?? '')?.[1];

/** Videos of a channel whose kind of opening is known, with their id on the platform (null while not published). */
export function openedVideos(channelDir) {
  return videoFolders(channelDir).flatMap(({ name, dir, kind }) => {
    const type = readOpenings(dir)?.type;
    if (!type) return [];
    const id = ['instagram', 'tiktok'].includes(kind) ? postCode(readJson(path.join(dir, 'posted.json'))?.url) : readJson(path.join(dir, 'upload.json'))?.videoId ?? youtubeId(readJson(path.join(dir, 'marked.json'))?.url);
    return [{ name, kind, type, id: id ?? null }];
  });
}

/** The second at which "still watching" is read: the opening of a Short is over sooner. */
export const startSecond = (length) => (length <= 180 ? 5 : 30);
/** Viewers still there at that second, in percent, out of YouTube's points [[part of the video 0.01-1, share]]. */
export function watchingAt(points, length) {
  const at = startSecond(length) / length;
  const sorted = [...points].sort((a, b) => a[0] - b[0]);
  const next = sorted.findIndex(([part]) => part >= at);
  if (!length || next < 0) return null;
  const [part, share] = sorted[next];
  const [oldPart, oldShare] = sorted[next - 1] ?? [0, 1];
  return Math.round((oldShare + (share - oldShare) * ((at - oldPart) / (part - oldPart || 1))) * 1000) / 10;
}

/** Fewer videos of a kind, younger videos or fewer views say nothing. */
export const enough = { videos: 3, days: 7, views: 100, lead: 1.15 };
const median = (list) => { const sorted = [...list].sort((a, b) => a - b); const half = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2; };

/** One entry per platform: { place, known, counted, types: [{ type, videos, value }], verdict: 'notEnough' | 'noDifference' | 'leads', best? }. */
export function openingResults(channelsDir, slug, now = Date.now()) {
  const numbers = (name) => readJson(channelData(channelsDir, slug, name)) ?? {};
  const youtube = numbers('statistics.json');
  const seen = { instagram: numbers('instagram-statistics.json').posts ?? [], tiktok: numbers('tiktok-statistics.json').videos ?? [] };
  const measured = ({ kind, id }) => {
    if (!id) return null;
    if (kind in seen) {
      const post = seen[kind].find((item) => postCode(item.url) === id);
      return post && { views: post.views, publishedAt: post.publishedAt, value: kind === 'instagram' ? post.seconds : post.views };
    }
    const video = (youtube.videos ?? []).find((item) => item.id === id);
    return video && { views: video.views, publishedAt: video.publishedAt, value: youtube.starts?.[id]?.watching };
  };
  const videos = openedVideos(path.join(channelsDir, slug));
  return ['long', 'shorts', 'instagram', 'tiktok'].flatMap((place) => {
    const here = videos.filter((video) => video.kind === place);
    if (!here.length) return [];
    const counted = here.flatMap((video) => {
      const found = measured(video);
      return found && Number.isFinite(found.value) && found.views >= enough.views && now - Date.parse(found.publishedAt) >= enough.days * 86_400_000 ? [{ type: video.type, value: found.value }] : [];
    });
    const types = Object.keys(openingTypes).flatMap((type) => {
      const values = counted.filter((item) => item.type === type).map((item) => item.value);
      return values.length ? [{ type, videos: values.length, value: Math.round(median(values) * 10) / 10 }] : [];
    }).sort((a, b) => b.value - a.value);
    const ready = types.filter((item) => item.videos >= enough.videos);
    const leads = ready.length > 1 && ready[0].value >= ready[1].value * enough.lead;
    return [{ place, known: here.length, counted: counted.length, types, verdict: ready.length < 2 ? 'notEnough' : leads ? 'leads' : 'noDifference', ...(leads ? { best: ready[0].type } : {}) }];
  });
}

const words = {
  tr: {
    title: 'Açılışlar', none: 'Açılış türü bilinen video yok.',
    note: 'Bu kanalın kendi sayılarından FrameCrew yazar; burada yapılan değişiklik kaybolur.',
    place: { long: 'YouTube, uzun video', shorts: 'YouTube Shorts', instagram: 'Instagram Reels', tiktok: 'TikTok' },
    measure: { long: '30. saniyede hâlâ izleyenler (%)', shorts: '5. saniyede hâlâ izleyenler (%)', instagram: 'ortalama izleme (saniye)', tiktok: 'izlenme (TikTok izleme süresi vermez; açılışı yalnızca dolaylı gösterir)' },
    head: ['Açılış', 'Video', 'Ortanca'],
    counted: (all, used) => `Türü bilinen video: ${all}, sayılan: ${used} (en az ${enough.days} günlük ve ${enough.views} izlenmeli).`,
    notEnough: `Veri yetersiz: karşılaştırmak için en az iki türden ${enough.videos}'er video gerekir. Bundan sonuç çıkarma.`,
    noDifference: 'Türler arasında belirgin bir fark yok.',
    leads: (type) => `Şimdilik önde: ${type}. Bu bir ipucu, kanıt değil; konu ve kapak da sonucu etkiler.`,
  },
  en: {
    title: 'Openings', none: 'No video with a known kind of opening.',
    note: 'Written by FrameCrew from this channel\'s own numbers; changes made here are lost.',
    place: { long: 'YouTube, long video', shorts: 'YouTube Shorts', instagram: 'Instagram Reels', tiktok: 'TikTok' },
    measure: { long: 'still watching at second 30 (%)', shorts: 'still watching at second 5 (%)', instagram: 'average watch time (seconds)', tiktok: 'views (TikTok gives no watch time; this shows the opening only indirectly)' },
    head: ['Opening', 'Videos', 'Median'],
    counted: (all, used) => `Videos of a known kind: ${all}, counted: ${used} (at least ${enough.days} days old and ${enough.views} views).`,
    notEnough: `Not enough data: comparing takes ${enough.videos} videos each of at least two kinds. Draw no conclusion from this.`,
    noDifference: 'No clear difference between the kinds.',
    leads: (type) => `Ahead so far: ${type}. This is a hint, not proof; the subject and the thumbnail count as well.`,
  },
};

export function openingsText(results, language) {
  const lang = language === 'en' ? 'en' : 'tr';
  const t = words[lang];
  const part = ({ place, known: all, counted, types, verdict, best }) => ['', `## ${t.place[place]}`, '', `${t.measure[place][0].toLocaleUpperCase(lang)}${t.measure[place].slice(1)}.`, '',
    ...(types.length ? [`| ${t.head.join(' | ')} |`, '| --- | --- | --- |', ...types.map((item) => `| ${openingTypes[item.type][lang]} | ${item.videos} | ${item.value} |`), ''] : []),
    t.counted(all, counted), '', `**${verdict === 'leads' ? t.leads(openingTypes[best][lang]) : t[verdict]}**`];
  return [`# ${t.title}`, '', `_${t.note}_`, ...(results.length ? results.flatMap(part) : ['', t.none]), ''].join('\n');
}

/** Writes <channel>/openings.md when something in it is new, and returns its text. */
export function writeOpenings(channelsDir, slug, language, now) {
  const results = openingResults(channelsDir, slug, now);
  const text = openingsText(results, language);
  const file = path.join(channelsDir, slug, 'openings.md');
  if (results.length && (!existsSync(file) || readFileSync(file, 'utf8') !== text)) writeFileSync(file, text);
  return text;
}
