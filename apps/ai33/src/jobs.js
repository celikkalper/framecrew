// Jobs that go on while the chat waits: most tools give up on a call after a minute.
import path from 'node:path';
import { msg } from '../../../scripts/lang.mjs';
import { ApiError, download, submit, waitTask } from './api.js';
import { findAudio, markOf, openTask, record, remove, save } from './files.js';

const jobs = new Map();
export const getJob = (id) => jobs.get(id);
export const allJobs = () => [...jobs.values()];

export function startJob(kind, items, work) {
  const job = { id: `job-${jobs.size + 1}`, kind, status: 'running', note: '', started: Date.now(), credits: 0, cancel: false, items };
  jobs.set(job.id, job);
  job.promise = (async () => {
    try { await work(job); job.status = 'done'; } catch (error) { job.status = 'error'; job.error = error.message; }
    job.finished = Date.now();
  })();
  return job;
}

export function snapshot(job) {
  const names = (state) => job.items.filter((item) => item.status === state).map((item) => item.name);
  const failed = job.items.filter((item) => item.status === 'error');
  const recovered = job.items.filter((item) => item.recovered && item.status === 'done').map((item) => item.name);
  return {
    job_id: job.id, kind: job.kind, status: job.status,
    progress: `${names('done').length}/${job.items.length}`,
    seconds: Math.round(((job.finished ?? Date.now()) - job.started) / 1000),
    credits_spent: job.credits,
    ...(job.note && { note: job.note }), ...(job.error && { error: job.error }),
    ...(failed.length && { failed: failed.map(({ name, error, task_id }) => ({ name, error, task_id })) }),
    files: job.items.filter((item) => item.file).map((item) => item.file),
    ...(job.items.some((item) => item.srt) && { subtitles: job.items.filter((item) => item.srt).map((item) => item.srt) }),
    ...(recovered.length && { recovered_without_new_credits: recovered }),
    skipped: names('skipped'), stopped: names('stopped'),
  };
}

/** Waits for the jobs, but no longer than `ms`. */
export async function patient(list, ms) {
  let timer;
  await Promise.race([Promise.all(list.map((job) => job.promise)), new Promise((resolve) => { timer = setTimeout(resolve, ms); })]);
  clearTimeout(timer);
  return list.map((job) => (job.status === 'running' ? { still_working: true, message: msg('İş sürüyor. Sonucu ai33_wait ile al.', 'Still at work. Get the result with ai33_wait.'), ...snapshot(job) } : snapshot(job)));
}

/** Saves the files of a finished task. */
export async function collect(job, item, dir, task) {
  item.credit_cost = task.credit_cost;
  if (!item.recovered) job.credits += task.credit_cost ?? 0;
  if (task.status === 'error') { record({ closed: task.id }); throw new Error(task.error_message || msg('ai33 görevi hata verdi', 'The task failed at ai33')); }
  if (task.status !== 'done') throw new Error(msg(`Görev henüz bitmedi (%${task.progress ?? 0})`, `The task is not done yet (${task.progress ?? 0}%)`));
  const { audio_url: audio, srt_url: subtitles } = task.metadata ?? {};
  if (!audio) throw new Error(msg('Görev bitti ama ses adresi yok', 'The task is done but has no address for the recording'));
  const sound = await download(audio);
  const srt = path.join(dir, `${item.name}.srt`);
  const lines = subtitles ? await download(subtitles).catch(() => null) : null;
  // The subtitles of an older recording would not fit this one.
  if (lines) { save(srt, lines); item.srt = srt; } else remove(srt);
  let ending = '';
  try { ending = path.extname(new URL(audio).pathname).toLowerCase(); } catch { /* no address a file name can be read from */ }
  item.file = path.join(dir, `${item.name}${/^\.[a-z0-9]{2,5}$/.test(ending) ? ending : '.mp3'}`);
  save(item.file, sound);
  record({ closed: task.id });
  item.status = 'done';
}

const gone = (error) => error instanceof ApiError && [400, 403, 404, 410].includes(error.status);

/** A task that was sent and never collected (the program was closed) is fetched instead of paid for again. */
async function recover(job, item, dir, mark) {
  const id = openTask(dir, item.name, mark);
  if (!id) return false;
  item.recovered = true;
  item.task_id = id;
  try {
    const task = await waitTask(id);
    if (task.status !== 'error') { await collect(job, item, dir, { ...task, id }); return true; }
  } catch (error) {
    // Only when ai33 no longer has it is it made again; a broken connection must not cost credits.
    if (!gone(error)) throw error;
  }
  record({ closed: id });
  item.recovered = false;
  return false;
}

const busy = new Map();

/** One recording from start to end. */
export async function produce(job, item, dir, request, overwrite) {
  const place = path.join(dir, item.name);
  const before = busy.get(place);
  const work = (async () => {
    await before?.catch(() => {});
    // The same call came twice: the first one has made it meanwhile.
    if (before && findAudio(dir, item.name) && !overwrite) { item.status = 'skipped'; return; }
    item.status = 'running';
    const mark = markOf(request);
    if (await recover(job, item, dir, mark)) return;
    item.task_id = await submit({ ...request, file_name: item.name });
    record({ task_id: item.task_id, name: item.name, dir, mark, voice_id: request.voice_id, chars: request.text.length });
    await collect(job, item, dir, { ...await waitTask(item.task_id), id: item.task_id });
  })();
  busy.set(place, work);
  try { await work; } catch (error) { item.status = 'error'; item.error = error.message; throw error; } finally { if (busy.get(place) === work) busy.delete(place); }
}
