import { applyEvent, createOfficeState, type OfficeState } from '../domain/officeState';
import type { TimedEvent } from '../domain/types';
import type { Platform } from './liveConnection';
import type { Work } from './sides';

export const lobbyId = 'lobby';
/** The tab for work that belongs to no channel yet, e.g. finding a niche for a new one. */
export const generalTab = '-';
/** The calendar of all channels; a channel folder cannot have this name. */
export const calendarTab = '~calendar';
export const statisticsTab = '~statistics';

/** What the server knows about running work, by agent id or `stage:<id>`. */
export interface WorkProgress { endsAt?: number; unit?: 'visuals' | 'recordings'; done?: number; total?: number; flow?: number }

export interface JobInfo { id: string; platform: Platform | null; clientName: string | null; folder: string | null; channel: string | null; startedAt: number; connected: boolean;
  /** Nobody in the chat waits for the open card. */ silent?: boolean;
  /** A decision the chat still has to pick up. */ unheard?: boolean;
  progress?: Record<string, WorkProgress> }
export interface LiveClient { id: string; platform: Platform | null; name: string }
export interface LiveJob { info: JobInfo; office: OfficeState }
export interface ChannelVideo { slug: string; title: string; status: 'idea' | 'production' | 'ready' | 'uploaded' }
export interface SocialProfile { username: string | null; posts: number }
export interface Channel { slug: string; name: string; logo: string | null; connected: boolean; videoCount: number; videos: ChannelVideo[];
  /** False for a profile that lives on Instagram or TikTok alone. */ youtube: boolean;
  instagram: SocialProfile | null; tiktok: SocialProfile | null;
  /** Where it publishes, the ones named in its profile included. */ platforms: PlatformId[] }
/** Everything the office server knows: this folder's channels and tool, and each job with its own desks, feed and approvals. */
export interface LiveOffice { platform: Platform; channels: Channel[]; jobs: LiveJob[]; lobby: OfficeState; clients: LiveClient[]; news: News; /** Null until the user has said it. */ work: Work | null }
/** A newer version on GitHub, Obsidian notes that were changed on both sides, and notes with own rules that cannot be used. */
export interface News { newVersion: string | null; notesToCompare: string[]; ruleProblems: { note: string; problem: 'long' | 'unknown' }[] }
const newsOf = (message: Partial<News>): News => ({ newVersion: message.newVersion ?? null, notesToCompare: message.notesToCompare ?? [], ruleProblems: message.ruleProblems ?? [] });

export type LiveMessage =
  | { type: 'snapshot'; platform: Platform; channels: Channel[]; jobs: (JobInfo & { events: TimedEvent[] })[]; lobby: TimedEvent[]; clients: LiveClient[]; work?: Work | null } & Partial<News>
  | { type: 'office'; platform: Platform; channels: Channel[]; work?: Work | null } & Partial<News>
  | { type: 'event'; jobId: string; event: TimedEvent }
  | { type: 'job'; job: JobInfo }
  | { type: 'closed'; jobId: string }
  | { type: 'clients'; clients: LiveClient[] };

export const createLiveOffice = (): LiveOffice => ({ platform: 'claude', channels: [], jobs: [], lobby: createOfficeState(), clients: [], news: newsOf({}), work: null });
const replay = (events: TimedEvent[]) => events.reduce(applyEvent, createOfficeState());

export function applyLive(state: LiveOffice, message: LiveMessage): LiveOffice {
  switch (message.type) {
    case 'snapshot':
      return { platform: message.platform, channels: message.channels, jobs: message.jobs.map(({ events, ...info }) => ({ info, office: replay(events) })), lobby: replay(message.lobby), clients: message.clients, news: newsOf(message), work: message.work ?? null };
    case 'office': return { ...state, platform: message.platform, channels: message.channels, news: newsOf(message), work: message.work ?? null };
    case 'event':
      if (message.jobId === lobbyId) return { ...state, lobby: applyEvent(state.lobby, message.event) };
      return { ...state, jobs: state.jobs.map((job) => (job.info.id === message.jobId ? { ...job, office: applyEvent(job.office, message.event) } : job)) };
    case 'job': {
      const known = state.jobs.some((job) => job.info.id === message.job.id);
      return { ...state, jobs: known
        ? state.jobs.map((job) => (job.info.id === message.job.id ? { ...job, info: message.job } : job))
        : [...state.jobs, { info: message.job, office: createOfficeState() }] };
    }
    case 'closed': return { ...state, jobs: state.jobs.filter((job) => job.info.id !== message.jobId) };
    case 'clients': return { ...state, clients: message.clients };
    default: return state;
  }
}

/** The platforms the office knows by logo (apps/server/src/channels.js). */
export type PlatformId = 'youtube' | 'instagram' | 'tiktok' | 'facebook' | 'x' | 'threads' | 'linkedin' | 'pinterest' | 'snapchat' | 'twitch' | 'kick' | 'reddit' | 'telegram' | 'whatsapp' | 'discord' | 'bluesky' | 'spotify';
/** The places with a side of their own in the office. */
export type Social = 'youtube' | 'instagram' | 'tiktok';
/** Which side of the channel a job works for: by its folder, else by what it calls itself. */
export const socialOf = ({ info, office }: LiveJob): Social => {
  const folder = (info.folder ?? '').replace(/^.*channels\/[^/]+/, '').match(/(?:^|\/)(instagram|tiktok)(?:\/|$)/)?.[1] as Social | undefined;
  const kind = office.jobKind ?? '';
  return folder ?? (/tiktok/i.test(kind) ? 'tiktok' : /instagram|^(new)?post$|reel|carousel/i.test(kind) ? 'instagram' : 'youtube');
};

export interface ChannelTab { key: string; channel: Channel | null; jobs: LiveJob[]; waiting: number; running: boolean;
  /** Something is being done right now; `running` is also true for a job whose chat was closed. */ busy: boolean;
  socials: Social[] }

/** What needs the user first, then what is being worked on, then the rest as it was. */
export const tabsInNeed = (tabs: ChannelTab[]) => { const need = (tab: ChannelTab) => (tab.waiting ? 0 : tab.busy ? 1 : tab.running ? 2 : 3); return [...tabs].sort((a, b) => need(a) - need(b)); };
/** Tells the running jobs of a tab apart from later ones: a tab the user closed comes back with a new job. */
export const workOf = (tab: ChannelTab) => tab.jobs.filter((job) => !job.office.jobFinished).map((job) => job.info.id).sort().join(' ');
/** The other tabs in which something goes on. One that waits for the user is always there, closed or not. */
export const tabsNow = (tabs: ChannelTab[], current: string, closed: Record<string, string>) => tabsInNeed(tabs).filter((tab) => tab.key !== current && (tab.waiting > 0 || (tab.busy && closed[tab.key] !== workOf(tab))));
export const socialsOf = (channel: Channel | null, jobs: LiveJob[] = []): Social[] => (!channel ? [] : (['youtube', 'instagram', 'tiktok'] as const).filter((social) => channel[social] || jobs.some((job) => socialOf(job) === social)));

/** One tab per channel of the folder; the general tab only when there is something in it or no channel yet. */
export function channelTabs(state: LiveOffice): ChannelTab[] {
  const tab = (key: string, channel: Channel | null, jobs: LiveJob[], extra = 0): ChannelTab => ({
    key, channel, jobs, waiting: jobs.filter((job) => job.office.approval).length + extra, running: jobs.some((job) => !job.office.jobFinished),
    busy: jobs.some((job) => !job.office.jobFinished && (job.info.connected || Object.keys(job.info.progress ?? {}).length > 0)), socials: socialsOf(channel, jobs),
  });
  const known = new Set(state.channels.map((channel) => channel.slug));
  const loose = state.jobs.filter((job) => !job.info.channel || !known.has(job.info.channel));
  const tabs = state.channels.map((channel) => tab(channel.slug, channel, state.jobs.filter((job) => job.info.channel === channel.slug)));
  if (loose.length || state.lobby.approval || !tabs.length) tabs.push(tab(generalTab, null, loose, state.lobby.approval ? 1 : 0));
  return tabs;
}

/** Most in need of a look first: waiting for the user, running, newest. */
const pickJob = (jobs: LiveJob[]) => {
  const newest = [...jobs].reverse();
  return newest.find((job) => job.office.approval) ?? newest.find((job) => !job.office.jobFinished) ?? newest[0] ?? null;
};

export interface Choice { channel: string | null; job: string | null; social?: Social | null }

/** What is on screen for the user's choice. A chosen job is followed when it gets its channel folder. */
export function onScreen(state: LiveOffice, choice: Choice): { tabs: ChannelTab[]; tab: ChannelTab; social: Social; job: LiveJob | null; office: OfficeState } {
  const tabs = channelTabs(state);
  const chosen = state.jobs.find((job) => job.info.id === choice.job) ?? null;
  const tabOf = (job: LiveJob | null) => (job ? tabs.find((item) => item.jobs.includes(job)) : undefined);
  const tab = tabOf(chosen) ?? tabs.find((item) => item.key === choice.channel)
    ?? (state.lobby.approval ? tabs.find((item) => item.key === generalTab) : undefined) ?? tabOf(pickJob(state.jobs)) ?? tabs[0]!;
  // The side the user chose, else the one of the job that is looked at.
  const wanted = chosen ? socialOf(chosen) : choice.channel === tab.key ? choice.social : null;
  const first = pickJob(tab.jobs);
  const social = wanted && tab.socials.includes(wanted) ? wanted : first && tab.channel ? socialOf(first) : tab.socials[0] ?? 'youtube';
  const jobs = tab.channel ? tab.jobs.filter((job) => socialOf(job) === social) : tab.jobs;
  const moreUrgent = chosen?.office.jobFinished && jobs.some((job) => !job.office.jobFinished);
  const job = tab.key === generalTab && state.lobby.approval && !chosen ? null : chosen && !moreUrgent ? chosen : pickJob(jobs);
  return { tabs, tab: { ...tab, jobs }, social, job, office: job?.office ?? (tab.key === generalTab ? state.lobby : createOfficeState()) };
}
