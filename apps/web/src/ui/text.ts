import { getAgent } from '../domain/catalog';
import { getJobs } from '../domain/sampleJob';
import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import type { AgentStatus, TimedEvent } from '../domain/types';

export const statusText = (status: AgentStatus) => t().status[status];

export const clock = (at: number) => new Date(at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

/** Length of a video or sound, with its unit so that it is not taken for a time of day: "20:19 min", "12 s". */
export function lengthText(seconds: number): string {
  const s = t().render;
  const total = Math.max(1, Math.round(seconds));
  const two = (value: number) => String(value).padStart(2, '0');
  if (total < 60) return `${total} ${s.second}`;
  if (total < 3600) return `${Math.floor(total / 60)}:${two(total % 60)} ${s.minute}`;
  return `${Math.floor(total / 3600)}:${two(Math.floor(total / 60) % 60)}:${two(total % 60)} ${s.hour}`;
}

export interface FeedItem { who: string; text: string; tone?: 'fix' | 'pass' | 'you' }

export function describe(event: TimedEvent): FeedItem | null {
  const s = t();
  switch (event.type) {
    case 'job.started': {
      const request = (getJobs() as Record<string, { request: string }>)[event.kind]?.request ?? s.prepare(event.title);
      return { who: s.you, text: `${request}${event.promptName ? s.promptUsed(event.promptName) : ''}`, tone: 'you' };
    }
    case 'job.finished': return { who: s.office, text: s.jobFinishedFeed, tone: 'pass' };
    case 'agent.started': return { who: getAgent(event.agentId).name, text: event.task };
    case 'agent.finished': return { who: getAgent(event.agentId).name, text: event.output, tone: event.verdict };
    case 'agent.failed': return { who: getAgent(event.agentId).name, text: event.text, tone: 'fix' };
    case 'version.restored': return { who: s.office, text: s.restoredFeed(event.label, clock(event.pointAt)), tone: 'you' };
    case 'approval.requested': return { who: s.founderRoom, text: event.approval.title };
    case 'approval.decided': {
      const { approved, note, auto } = event.decision;
      if (auto) return { who: s.office, text: s.approvedBySetting };
      return { who: s.you, text: approved ? s.approved : s.sentBack(note?.trim() ?? ''), tone: 'you' };
    }
    default: return null;
  }
}
