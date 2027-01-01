// Compares what is heard in a recording with what the script says. Only the words: tone and stress need an ear.
// Works on the words whisper.cpp wrote down (scripts/listen.mjs), so every finding is a place to listen to, not a proven mistake.
const unspaced = new Set(['ja', 'zh', 'yue', 'th', 'lo', 'km', 'my', 'bo']);
const plain = (text) => text.replaceAll('İ', 'i').toLowerCase().normalize('NFKD').replaceAll('ı', 'i').replace(/[^\p{L}\p{N}]/gu, '');

// "73%" for "seventy-three percent", "$2" for "two dollars": the unit is heard as a sign, so it does not count.
const units = new Set(['percent', 'yuzde', 'prozent', 'dollar', 'dollars', 'dolar', 'cent', 'cents', 'sent', 'euro', 'euros', 'avro', 'pound', 'pounds', 'sterlin', 'lira', 'degrees', 'derece', 'porcentaje', 'pourcent']);

/** The words of a text as { raw, key }; in languages written without spaces every letter counts as a word. */
export function wordsOf(text, lang = '') {
  const clean = text.replace(/[*_`]/g, '').replace(/\[[^\]]*\]/g, ' ');
  const pieces = unspaced.has(lang) ? [...clean] : clean.split(/[\s–—/-]+/);
  return pieces.map((raw) => ({ raw, key: plain(raw) })).filter(({ key }) => key && !units.has(key));
}

const say = (words) => words.map(({ raw }) => raw).join(' ');
const letters = (words) => words.map(({ key }) => key).join('');

/** How alike two strings are, 0 to 1. */
export function likeness(a, b) {
  if (a === b) return 1;
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length, 1);
}

/** The places where the two lists of words differ: [{ at, wanted: [words], heard: [words], heardAt }]. */
export function differences(wanted, heard) {
  const width = heard.length + 1;
  const common = new Uint16Array((wanted.length + 1) * width);
  for (let i = wanted.length - 1; i >= 0; i -= 1) for (let j = heard.length - 1; j >= 0; j -= 1) {
    common[i * width + j] = wanted[i].key === heard[j].key ? common[(i + 1) * width + j + 1] + 1 : Math.max(common[(i + 1) * width + j], common[i * width + j + 1]);
  }
  const found = [];
  let open = null;
  const note = (i, j) => { open ??= { at: i, heardAt: j, wanted: [], heard: [] }; return open; };
  let i = 0;
  let j = 0;
  while (i < wanted.length || j < heard.length) {
    if (i < wanted.length && j < heard.length && wanted[i].key === heard[j].key) { if (open) { found.push(open); open = null; } i += 1; j += 1; }
    else if (j >= heard.length || (i < wanted.length && common[(i + 1) * width + j] >= common[i * width + j + 1])) { note(i, j).wanted.push(wanted[i]); i += 1; }
    else { note(i, j).heard.push(heard[j]); j += 1; }
  }
  if (open) found.push(open);
  // "baked aromas to" heard as "bake to roamers to": two places with one word between them are one place when they sound alike together.
  return found.reduce((merged, part) => {
    const last = merged.at(-1);
    const end = last ? last.at + last.wanted.length : 0;
    if (last && part.at - end <= 1) {
      const both = { ...last, wanted: wanted.slice(last.at, part.at + part.wanted.length), heard: heard.slice(last.heardAt, part.heardAt + part.heard.length) };
      if (letters(both.wanted) && letters(both.heard) && likeness(letters(both.wanted), letters(both.heard)) >= 0.6) return [...merged.slice(0, -1), both];
    }
    return [...merged, part];
  }, []);
}

const figures = (words) => words.filter(({ key }) => /\d/.test(key)).length;
/** "4,211" for "four thousand two hundred and eleven": written another way, said the same. */
const sameFigure = (part) => Boolean(part.wanted.length && part.heard.length && (figures(part.wanted) || figures(part.heard)))
  && Math.abs(part.wanted.length - part.heard.length) <= 6 * Math.max(figures(part.wanted), figures(part.heard));
const isName = (word) => /^\p{Lu}/u.test(word.raw.replace(/^[^\p{L}]+/u, ''));

/**
 * What to listen to in one recording. level LISTEN: words are missing, repeated or added, or the end is cut; HINT: one word sounded
 * different, which is often the recogniser's own mistake with a name. Returns [{ level, id, wanted, heard }].
 */
export function compareSpeech(script, heardText, { lang = '', cutEnd = false } = {}) {
  const wanted = wordsOf(script, lang);
  const heard = wordsOf(heardText, lang);
  if (!wanted.length) return [];
  if (!heard.length) return [{ level: 'LISTEN', id: 'silent', wanted: '', heard: '' }];
  const findings = [];
  // A letter is a word in languages without spaces, so more of them have to be missing before it counts.
  const several = unspaced.has(lang) ? 4 : 2;
  let endMissing = false;
  const all = differences(wanted, heard);
  const parts = all.filter((part) => !sameFigure(part));
  const count = (list) => list.reduce((sum, part) => sum + part.wanted.length, 0);
  // Hardly a word of the script: an empty recording, or the one of another scene. Figures written another way don't count either way.
  const plainWords = wanted.length - count(all) + count(parts);
  if (plainWords >= 6 && wanted.length - count(all) < plainWords * 0.35 && likeness(letters(wanted), letters(heard)) < 0.5) return [{ level: 'LISTEN', id: heard.length < wanted.length * 0.3 ? 'silent' : 'other', wanted: '', heard: say(heard.slice(0, 12)) }];
  for (const part of parts) {
    const gone = letters(part.wanted);
    const came = letters(part.heard);
    const atEnd = part.at + part.wanted.length === wanted.length;
    if (gone && came) {
      const alike = likeness(gone, came);
      // "past" and "passed", "Ibáñez" and "Ibanias": one or two words that sound alike are not worth a line.
      if (alike >= (Math.max(part.wanted.length, part.heard.length) <= 3 ? 0.5 : 0.6)) continue;
      const fewer = part.wanted.length - part.heard.length;
      if (fewer >= several + 1 && came.length < gone.length * 0.5) { findings.push({ level: 'LISTEN', id: atEnd ? 'end' : 'missing', wanted: say(part.wanted), heard: say(part.heard) }); endMissing ||= atEnd; }
      else if (-fewer >= several + 1 && gone.length < came.length * 0.5) findings.push({ level: 'LISTEN', id: 'added', wanted: say(part.wanted), heard: say(part.heard) });
      else findings.push({ level: part.wanted.length > 2 && alike < 0.4 && !part.wanted.some(isName) ? 'LISTEN' : 'HINT', id: 'different', wanted: say(part.wanted), heard: say(part.heard) });
    } else if (gone) {
      const level = part.wanted.length >= several || (atEnd && gone.length > 2) ? 'LISTEN' : 'HINT';
      if (level === 'HINT' && gone.length <= 3) continue; // "the", "ve": too short to be sure about
      findings.push({ level, id: atEnd ? 'end' : 'missing', wanted: say(part.wanted), heard: '' });
      endMissing ||= atEnd;
    } else {
      const before = letters(heard.slice(Math.max(0, part.heardAt - part.heard.length), part.heardAt));
      const after = letters(heard.slice(part.heardAt + part.heard.length, part.heardAt + 2 * part.heard.length));
      const again = came.length > 2 && (before === came || after === came);
      if (!again && part.heard.length < several && came.length <= 3) continue;
      findings.push({ level: again || part.heard.length >= several ? 'LISTEN' : 'HINT', id: again ? 'repeated' : 'added', wanted: '', heard: say(part.heard) });
    }
  }
  if (cutEnd && !endMissing) findings.push({ level: 'HINT', id: 'cut', wanted: say(wanted.slice(-4)), heard: '' });
  return findings;
}

/** Loudness of a 16-bit mono WAV in frames of 20 ms, in dB. */
export function levels(wav, rate = 16000) {
  const start = wav.indexOf('data', 12, 'latin1') + 8;
  const step = Math.round(rate * 0.02);
  const out = [];
  for (let at = start; at + step * 2 <= wav.length; at += step * 2) {
    let sum = 0;
    for (let index = 0; index < step; index += 1) sum += wav.readInt16LE(at + index * 2) ** 2;
    out.push(10 * Math.log10(sum / step / 32768 ** 2 + 1e-12));
  }
  return out;
}

/** The sound stops in the middle of a word: the last moment is nearly as loud as the speech itself. */
export function endsAbruptly(level) {
  if (level.length < 25) return false;
  const speech = [...level].sort((a, b) => b - a)[Math.floor(level.length * 0.3)];
  return speech > -50 && Math.max(...level.slice(-2)) > speech - 6;
}

/** The longest silence inside the speech, in seconds: { at, seconds }, or null. */
export function longestPause(level) {
  const loud = [...level].sort((a, b) => b - a)[Math.floor(level.length * 0.3)] ?? -60;
  const quiet = Math.min(-38, loud - 20);
  const first = level.findIndex((value) => value > quiet);
  const last = level.findLastIndex((value) => value > quiet);
  let best = null;
  for (let index = first, from = -1; index <= last && first >= 0; index += 1) {
    if (level[index] <= quiet) { if (from < 0) from = index; }
    else if (from >= 0) { const seconds = (index - from) * 0.02; if (seconds > (best?.seconds ?? 0)) best = { at: from * 0.02, seconds }; from = -1; }
  }
  return best;
}

/**
 * Cuts a recording at its pauses into pieces of at most `most` seconds: [[from, to]] in seconds.
 * The recogniser hears 30 seconds at a time; given more, it sometimes leaves out half a minute by itself.
 */
export function piecesOf(level, most = 28) {
  const frames = Math.round(most / 0.02);
  const loud = [...level].sort((a, b) => b - a)[Math.floor(level.length * 0.3)] ?? -60;
  const cuts = [0];
  while (level.length - cuts.at(-1) > frames) {
    const from = cuts.at(-1);
    let best = null;
    for (let index = from + Math.round(frames / 3), start = -1; index <= from + frames; index += 1) {
      const quiet = index < from + frames && level[index] < loud - 20;
      if (quiet && start < 0) start = index;
      else if (!quiet && start >= 0) { if (index - start >= 8 && (!best || index - start >= best.length * 0.7)) best = { at: Math.round((start + index) / 2), length: index - start }; start = -1; }
    }
    // No pause at all: the quietest moment of the last third.
    if (!best) { const late = from + Math.round((frames * 2) / 3); let at = late; for (let index = late; index < from + frames; index += 1) if (level[index] < level[at]) at = index; best = { at }; }
    cuts.push(best.at);
  }
  return cuts.map((from, index) => [from * 0.02, (cuts[index + 1] ?? level.length) * 0.02]);
}

/** Which of these recordings [{ text, size }] are long for their text, compared with the others of the video. A sentence said twice shows here even when the recogniser swallows it. */
export function longForText(list) {
  const lengths = list.map(({ text }) => [...text].reduce((sum, letter) => sum + (/\d/.test(letter) ? 5 : /[\p{L}]/u.test(letter) ? 1 : 0), 0) || 1);
  const pace = list.map(({ size }, index) => size / lengths[index]);
  const usual = [...pace].sort((a, b) => a - b)[Math.floor((pace.length - 1) / 2)];
  return list.map(({ size }, index) => list.length >= 4 && pace[index] >= usual * 1.08 && size / usual - lengths[index] >= 20);
}
