// The office's own ai33 tool (MCP): turns text into recordings with the user's ai33.pro account.
import { msg } from '../../../scripts/lang.mjs';
import { McpServer, StdioServerTransport, z } from '../../server/src/mcp.js';
import * as api from './api.js';
import { audioFolder, findAudio, lastNumber, outputFolder, pad, safeName } from './files.js';
import { allJobs, collect, getJob, patient, produce, snapshot, startJob } from './jobs.js';

const patience = Number(process.env.AI33_PATIENCE_MS ?? 40_000);
const server = new McpServer({ name: 'FrameCrewAi33', version: '1.0.0' });

function tool(name, description, inputSchema, work) {
  server.registerTool(name, { description, inputSchema }, async (input) => {
    try { return { content: [{ type: 'text', text: JSON.stringify(await work(input), null, 2) }] }; } catch (error) {
      return { isError: true, content: [{ type: 'text', text: error.message }] };
    }
  });
}

const flag = z.boolean().optional();
const voiceId = z.string().min(3).describe("Voice id with its provider in front, e.g. 'elevenlabs_...', 'minimax_...', 'edge_tr-TR-AhmetNeural', 'clone_...'; found with ai33_voices");
const speed = z.number().min(0.5).max(1.5).optional().describe('0.5 to 1.5 (default 1)');
const where = {
  video: z.string().optional().describe("The video folder in the office, e.g. 'workspace/channels/<channel>/videos/<video>': the recordings go straight into its audio folder as NN.mp3. Always give it for the recordings of a video"),
  project: z.string().optional().describe('Only without `video` (trying out a voice): name of a folder in ai33-out in the user\'s home folder'),
};
const options = {
  with_transcript: flag.describe('true: also saves the subtitles (.srt) beside the recording'),
  pronunciation_dictionary_id: z.number().int().optional().describe('From ai33_dictionary; changes only what is heard'),
  overwrite: flag.describe('true: makes a recording again that is already there, for new credits (default false)'),
};
const free = 'Repeating the same call is safe: recordings that are there are left alone, and one that was paid for but never arrived is fetched without new credits.';

const enough = async () => { if (await api.credits() < 1) throw new Error(msg('ai33 kredisi bitmiş görünüyor.', 'The ai33 credits seem to be used up.')); };

/** One recording: ai33_speak and ai33_dialogue. */
async function single(kind, input, prefix, request) {
  const dir = audioFolder(input);
  const name = input.name ? safeName(input.name, pad(1)) : `${prefix}${pad(lastNumber(dir, prefix) + 1)}`;
  const there = findAudio(dir, name);
  if (there && !input.overwrite) throw new Error(msg(`${there} zaten var; kredi harcanmadı. Yeniden yapmak için overwrite: true ver ya da başka bir ad seç.`, `${there} is already there; no credits were spent. Give overwrite: true to make it again, or another name.`));
  await enough();
  const item = { name, status: 'pending' };
  const [result] = await patient([startJob(kind, [item], (job) => produce(job, item, dir, request, input.overwrite))], patience);
  return result;
}
const prefixOf = (input, word) => (input.video ? '' : word);

tool('ai33_status', 'Is the ai33 key saved, how many credits are left and are the voice providers well. Call it before the first recording.', {}, async () => {
  if (!api.readKey()) return { api_key: false, how: api.keyHelp };
  const [credits, health] = await Promise.allSettled([api.credits(), api.health()]);
  const value = (result) => (result.status === 'fulfilled' ? result.value : result.reason.message);
  return { api_key: true, credits: value(credits), providers: value(health), folder_without_video: outputFolder };
});

tool('ai33_voices', "Lists voices. The voice_id is given to ai33_speak as it is. For Turkish try language 'Turkish' or 'tr-TR', or search.", {
  provider: z.enum(api.providers), search: z.string().optional().describe('Looks in name, description, language, gender and tags'),
  language: z.string().optional(), gender: z.string().optional().describe('Male | Female'),
  page: z.number().int().min(1).optional(), page_size: z.number().int().min(1).max(100).optional().describe('Default 30'),
}, async (input) => {
  const { data = [], pagination } = await api.voices(input);
  return { count: data.length, pagination, voices: data.map(({ voice_id, name, language, gender, tags, preview_url }) => ({ voice_id, name, language, gender, tags, preview_url })) };
});

tool('ai33_speak', `Records one text. Spends credits. A long one comes back as still_working with a job_id: get it with ai33_wait. ${free}`, {
  text: z.string().min(1).max(1_000_000), voice_id: voiceId, speed, ...where,
  name: z.string().optional().describe("File name without its ending, e.g. '04' for scene 4 (default: the next number)"), ...options,
}, (input) => single('speak', input, prefixOf(input, msg('ses-', 'voice-')), { text: input.text, voice_id: input.voice_id, speed: input.speed, with_transcript: input.with_transcript, pronunciation_dictionary_id: input.pronunciation_dictionary_id }));

tool('ai33_speak_batch', `Records many texts, each into a file of its own (01.mp3, 02.mp3...). One that fails does not stop the others. Goes on in the background: get the result with ai33_wait. Spends credits; max_credits sets a limit. ${free}`, {
  lines: z.array(z.object({ text: z.string().min(1), name: z.string().optional().describe('File name of this one, without its ending') })).min(1).max(200),
  voice_id: voiceId, speed, ...where,
  start_number: z.number().int().min(1).optional().describe('Number of the first file (default 1)'),
  concurrency: z.number().int().min(1).max(4).optional().describe('How many at once (default 2)'),
  max_credits: z.number().positive().optional().describe('No new one is begun once this is reached; those under way are finished, so it can be passed by a little'),
  ...options,
}, async (input) => {
  const dir = audioFolder(input);
  const prefix = prefixOf(input, msg('ses-', 'voice-'));
  const items = input.lines.map((line, index) => {
    const number = `${prefix}${pad((input.start_number ?? 1) + index)}`;
    return { name: line.name ? safeName(line.name, number) : number, status: 'pending' };
  });
  const twice = items.find((item, index) => items.findIndex((other) => other.name === item.name) !== index);
  if (twice) throw new Error(msg(`"${twice.name}" adı iki kez geçiyor; kredi harcanmadı.`, `The name "${twice.name}" is there twice; no credits were spent.`));
  if (items.some((item) => input.overwrite || !findAudio(dir, item.name))) await enough();
  const job = startJob('batch', items, async (self) => {
    let next = 0;
    const worker = async () => {
      while (next < items.length) {
        const index = next;
        next += 1;
        const item = items[index];
        const full = input.max_credits !== undefined && self.credits >= input.max_credits;
        if (self.cancel || full) {
          item.status = 'stopped';
          self.note = self.cancel ? msg('Durduruldu: yeni ses başlatılmadı', 'Stopped: no new recording was begun') : msg(`Kredi sınırına (${input.max_credits}) ulaşıldı; kalanlar başlatılmadı`, `The limit of ${input.max_credits} credits was reached; the rest was not begun`);
        } else if (!input.overwrite && findAudio(dir, item.name)) item.status = 'skipped';
        else await produce(self, item, dir, { text: input.lines[index].text, voice_id: input.voice_id, speed: input.speed, with_transcript: input.with_transcript, pronunciation_dictionary_id: input.pronunciation_dictionary_id }, input.overwrite).catch(() => {}); // the item tells what went wrong
      }
    };
    await Promise.all(Array.from({ length: input.concurrency ?? 2 }, worker));
  });
  return (await patient([job], patience))[0];
});

tool('ai33_dialogue', `Records a conversation into one file. The lines begin with 'A>', 'B>'...; the letters follow the order of speakers. Spends credits. ${free}`, {
  text: z.string().min(1).describe("e.g. 'A> Hello.\\nB> Hi.'"),
  speakers: z.array(z.object({ voice_id: voiceId, speed })).min(2).max(8),
  delay: z.number().min(0).max(5).optional().describe('Seconds between speakers'), ...where, name: z.string().optional(), ...options,
}, (input) => single('dialogue', input, prefixOf(input, msg('diyalog-', 'dialogue-')), { text: input.text, speakers: input.speakers, delay: input.delay, with_transcript: input.with_transcript, pronunciation_dictionary_id: input.pronunciation_dictionary_id }));

tool('ai33_wait', 'Waits up to 40 seconds for jobs and tells how they stand; call it again while one is still_working. Give the job ids you got: without any it shows the last ten.', {
  job_ids: z.array(z.string()).optional(),
}, async ({ job_ids: ids }) => ({
  jobs: await patient(ids?.length ? ids.map((id) => getJob(id) ?? (() => { throw new Error(msg(`${id} diye bir iş yok; araç yeniden başlamış olabilir. Aynı isteği tekrarla: gönderilmiş sesler yeni kredi harcamadan iner.`, `There is no job ${id}; the tool may have been started again. Repeat the same call: what was sent is fetched without new credits.`)); })()) : allJobs().slice(-10), patience),
}));

tool('ai33_cancel', 'Begins no new recordings in a batch. Those already sent to ai33 are finished and saved, as their credits are spent.', { job_id: z.string() }, async ({ job_id: id }) => {
  const job = getJob(id);
  if (!job) throw new Error(msg(`${id} diye bir iş yok.`, `There is no job ${id}.`));
  job.cancel = true;
  return { cancelled: true, ...snapshot(job) };
});

tool('ai33_task', 'Looks at the tasks at ai33 itself: the last ones, or one by its id. With download: true a finished one is saved without new credits.', {
  task_id: z.string().optional(), download: flag, ...where, name: z.string().optional().describe('File name for the download, without its ending'),
  limit: z.number().int().min(1).max(50).optional().describe('Length of the list (default 10)'),
}, async (input) => {
  const brief = (task) => ({ id: task.id, type: task.type, status: task.status, progress: task.progress, credit_cost: task.credit_cost, created_at: task.created_at, audio_url: task.metadata?.audio_url, srt_url: task.metadata?.srt_url, error: task.error_message ?? undefined });
  if (!input.task_id) { const { total, data = [] } = await api.listTasks(input.limit ?? 10); return { total, tasks: data.map(brief) }; }
  const task = { ...await api.getTask(input.task_id), id: input.task_id };
  if (!input.download) return brief(task);
  const dir = audioFolder(input);
  const prefix = prefixOf(input, msg('ses-', 'voice-'));
  const name = input.name ? safeName(input.name, pad(1)) : `${prefix}${pad(lastNumber(dir, prefix) + 1)}`;
  if (findAudio(dir, name)) throw new Error(msg(`${name} zaten var; başka bir ad seç.`, `${name} is already there; choose another name.`));
  const item = { name, status: 'running', task_id: task.id, recovered: true };
  const job = startJob('fetch', [item], (self) => collect(self, item, dir, task));
  await job.promise;
  return { ...brief(task), ...snapshot(job) };
});

tool('ai33_dictionary', 'Says words differently than they are written (brand names, short forms). list | create | preview; the id of create is given to ai33_speak as pronunciation_dictionary_id. The text itself stays. Try it with preview first.', {
  action: z.enum(['list', 'create', 'preview']), name: z.string().optional(), text: z.string().optional().describe('For preview'),
  rules: z.array(z.object({ from: z.string().min(1), to: z.string().min(1).describe('As it is said'), matchType: z.enum(['word', 'contains']).optional().describe('Whole word (default) or part of one'), caseSensitive: flag })).optional(),
}, async ({ action, name, text, rules }) => {
  if (action === 'list') return api.dictionaries();
  const other = action === 'preview' ? text : name;
  if (!rules?.length || !other) throw new Error(`${action}: rules + ${action === 'preview' ? 'text' : 'name'}`);
  return action === 'preview' ? api.previewDictionary(text, rules) : api.createDictionary(name, rules);
});

await server.connect(new StdioServerTransport());
