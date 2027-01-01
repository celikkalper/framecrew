import { describe, expect, it } from 'vitest';
import { applyLive, channelTabs, createLiveOffice, generalTab, onScreen, socialOf, socialsOf, tabsInNeed, tabsNow, workOf, type Channel, type JobInfo, type LiveMessage } from './liveJobs';

const info = (id: string, channel: string | null): JobInfo => ({ id, platform: 'claude', clientName: null, folder: null, channel, startedAt: 1, connected: true });
const channel = (slug: string): Channel => ({ slug, name: slug.toUpperCase(), logo: null, connected: false, videoCount: 0, videos: [], youtube: true, instagram: null, tiktok: null, platforms: ['youtube'] });
const event = (jobId: string, value: object): LiveMessage => ({ type: 'event', jobId, event: { at: 1, ...value } } as LiveMessage);
const started = (id: string) => event(id, { type: 'job.started', kind: 'video', title: id, stages: [] });
const asked = (id: string) => event(id, { type: 'approval.requested', approval: { id: `ask-${id}`, stageId: 's', kind: 'plan', title: id, body: '' } });
const run = (...messages: LiveMessage[]) => messages.reduce(applyLive, createLiveOffice());
const place: LiveMessage = { type: 'office', platform: 'antigravity', channels: [channel('bread'), channel('trains')] };
const nothing = { channel: null, job: null };

describe('channel tabs', () => {
  it('shows every channel of the folder, also without a job', () => {
    expect(channelTabs(run(place)).map((tab) => tab.key)).toEqual([generalTab, 'bread', 'trains']);
    expect(channelTabs(run()).map((tab) => tab.key)).toEqual([generalTab]);
    const { tab, job, office } = onScreen(run(place), { channel: 'trains', job: null });
    expect([tab.key, job, office.jobTitle]).toEqual(['trains', null, null]);
  });

  it('keeps the jobs of two channels apart and opens no channel by itself', () => {
    const state = run(place, { type: 'job', job: info('a', 'bread') }, started('a'), asked('a'), { type: 'job', job: info('b', 'trains') }, started('b'));
    expect(channelTabs(state).map((tab) => [tab.key, tab.waiting, tab.running])).toEqual([[generalTab, 0, false], ['bread', 1, true], ['trains', 0, true]]);
    const first = onScreen(state, nothing);
    expect([first.tab.key, first.job, first.office.jobTitle]).toEqual([generalTab, null, null]);
    expect(tabsNow(first.tabs, first.tab.key, {}).map((tab) => tab.key)).toEqual(['bread', 'trains']);
    expect(onScreen(state, { channel: 'gone', job: null }).tab.key).toBe(generalTab);
    expect(onScreen(state, { channel: 'bread', job: null }).job?.info.id).toBe('a');
    expect(onScreen(state, { channel: 'trains', job: null }).office.jobTitle).toBe('b');
  });

  it('keeps a closed tab away until it waits for the user or gets another job', () => {
    const state = run(place, { type: 'job', job: info('a', 'bread') }, started('a'));
    const closed = { bread: workOf(channelTabs(state)[1]!) };
    const seen = (live: typeof state, gone: Record<string, string> = closed) => tabsNow(channelTabs(live), 'trains', gone).map((tab) => tab.key);
    expect([seen(state, {}), seen(state)]).toEqual([['bread'], []]);
    expect(seen(applyLive(state, asked('a')))).toEqual(['bread']);
    expect(seen([{ type: 'job', job: info('b', 'bread') } as LiveMessage, started('b')].reduce(applyLive, state))).toEqual(['bread']);
  });

  it('follows a new channel job from the general tab to its channel', () => {
    const before = run(place, { type: 'job', job: info('n', null) }, started('n'));
    expect(onScreen(before, nothing).tab.key).toBe(generalTab);
    expect(onScreen(applyLive(before, { type: 'job', job: info('n', 'trains') }), { channel: generalTab, job: 'n' }).tab.key).toBe('trains');
  });

  it('moves on from a finished job to a running one of the same channel, and shows a question outside any job', () => {
    const state = run(place, { type: 'job', job: info('a', 'bread') }, started('a'), event('a', { type: 'job.finished' }), { type: 'job', job: info('b', 'bread') }, started('b'));
    expect(onScreen(state, { channel: 'bread', job: 'a' }).job?.info.id).toBe('b');
    const lobby = applyLive(state, asked('lobby'));
    expect(onScreen(lobby, nothing).office.approval?.id).toBe('ask-lobby');
  });
});

describe('YouTube and Instagram of one channel', () => {
  const both: LiveMessage = { type: 'office', platform: 'claude', channels: [{ ...channel('bread'), instagram: { username: 'bread', posts: 1 } }, channel('trains')] };
  const at = (id: string, folder: string): LiveMessage => ({ type: 'job', job: { ...info(id, 'bread'), folder: `workspace/channels/${folder}` } });

  it('tells the side of a job by its folder or its kind', () => {
    const state = run(both, at('v', 'bread/videos/crust'), started('v'), at('p', 'bread/instagram/posts/keep'), started('p'), at('r', 'bread/videos/crust/instagram/reel'), started('r'), at('s', 'bread'), event('s', { type: 'job.started', kind: 'instagramSetup', title: 's', stages: [] }), at('i', 'instagram-tips/videos/one'), started('i'));
    expect(state.jobs.map((job) => [job.info.id, socialOf(job)])).toEqual([['v', 'youtube'], ['p', 'instagram'], ['r', 'instagram'], ['s', 'instagram'], ['i', 'youtube']]);
  });

  it('gives TikTok a side of its own', () => {
    const state = run(both, at('v', 'bread/videos/crust'), started('v'), at('p', 'bread/tiktok/posts/keep'), started('p'), at('r', 'bread/videos/crust/tiktok/clip'), started('r'), at('s', 'bread'), event('s', { type: 'job.started', kind: 'tiktokSetup', title: 's', stages: [] }));
    expect(state.jobs.map(socialOf)).toEqual(['youtube', 'tiktok', 'tiktok', 'tiktok']);
    expect(socialsOf(state.channels[0]!, state.jobs)).toEqual(['youtube', 'instagram', 'tiktok']);
  });

  it('shows the jobs of the chosen side only, and opens on the side that waits', () => {
    const state = run(both, at('v', 'bread/videos/crust'), started('v'), at('p', 'bread/instagram/posts/keep'), started('p'), asked('p'));
    const seen = (social?: 'youtube' | 'instagram') => { const { tab, social: side, job } = onScreen(state, { channel: 'bread', job: null, social }); return [side, tab.jobs.length, job?.info.id]; };
    expect(seen()).toEqual(['instagram', 1, 'p']);
    expect(seen('youtube')).toEqual(['youtube', 1, 'v']);
    expect(onScreen(state, { channel: 'bread', job: 'v', social: 'instagram' }).social).toBe('youtube');
    // A side that the channel does not have is never opened.
    expect(onScreen(run(place), { channel: 'trains', job: null, social: 'instagram' }).social).toBe('youtube');
  });

  it('lists the channel that waits first, then the one at work; a closed chat is not at work', () => {
    const state = run({ ...both, channels: ['a', 'b', 'c', 'd'].map(channel) } as LiveMessage, { type: 'job', job: { ...info('1', 'b'), connected: false } }, started('1'), { type: 'job', job: info('2', 'c') }, started('2'), { type: 'job', job: info('3', 'd') }, started('3'), asked('3'));
    expect(tabsInNeed(channelTabs(state).slice(1)).map((tab) => [tab.key, tab.busy])).toEqual([['d', true], ['c', true], ['b', false], ['a', false]]);
  });
});
