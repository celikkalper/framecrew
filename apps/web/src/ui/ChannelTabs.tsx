import { useState, type CSSProperties } from 'react';
import { CalendarDays, ChartLine, CircleCheck, CircleDashed } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { cn } from '@/lib/utils';
import { calendarTab, statisticsTab, type Channel, type LiveJob } from '../live/liveJobs';
import { type Platform } from '../live/liveConnection';
import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import { Hint, Panel, Title } from './kit';

export const platformNames: Record<Platform, string> = { claude: 'Claude', gemini: 'Gemini CLI', antigravity: 'Antigravity', codex: 'Codex (ChatGPT)' };

/** The AI tool this office folder is set up for. Only shown: the tool's setup command decides it. */
export function ToolBadge({ platform, connected }: { platform: Platform; connected: boolean }) {
  const s = t();
  const state = connected ? s.toolConnected : s.toolNotConnected;
  return (
    <span className={"flex items-center gap-1.5 rounded-sm border bg-card px-2 py-1 text-xs font-medium whitespace-nowrap text-muted-foreground"} title={`${s.toolLabel}: ${platformNames[platform]} (${state})`}>
      {connected ? <CircleCheck className="size-3.5 flex-none text-pass" aria-hidden="true" /> : <CircleDashed className="size-3.5 flex-none" aria-hidden="true" />}
      <span className="sr-only">{s.toolLabel}: </span>{platformNames[platform]}{connected ? <span>{state.toLocaleLowerCase(locale())}</span> : <span className="sr-only"> ({state})</span>}
    </span>
  );
}

/** Calendar and statistics are no channels, so they are filled. The open one has a ring. */
const viewClass = 'border-transparent text-white hover:text-white hover:opacity-90 aria-[current]:ring-2 aria-[current]:ring-foreground dark:text-background dark:hover:text-background';

/** Calendar and statistics of all channels, in the top row; small screens have them at the bottom. */
export function ViewButtons({ selected, onSelect, className }: { selected: string | null; onSelect: (key: string) => void; className?: string }) {
  const s = t();
  return (
    <nav aria-label={s.views} className={cn('flex items-center gap-2 max-lg:hidden', className)}>
      {([[calendarTab, CalendarDays, s.calendar.title, 'bg-calendar hover:bg-calendar'], [statisticsTab, ChartLine, s.statistics.title, 'bg-statistics hover:bg-statistics']] as const).map(([key, Icon, name, colour]) => (
        <Button key={key} className={cn(viewClass, colour)} title={`${name}: ${s.calendar.allChannels}`} aria-current={selected === key ? 'page' : undefined} onClick={() => onSelect(key)}><Icon aria-hidden="true" />{name}</Button>
      ))}
    </nav>
  );
}

/** Only when one channel has more than one job on screen. */
export function JobPicker({ jobs, selected, onSelect }: { jobs: LiveJob[]; selected: string | null; onSelect: (id: string) => void }) {
  if (jobs.length < 2) return null;
  const s = t();
  return (
    <label className="mb-2 flex items-center gap-2 text-[13px] text-muted-foreground *:data-[slot=native-select-wrapper]:flex-1">{s.jobs}
      <NativeSelect size="sm" className="text-foreground" value={selected ?? ''} onChange={(event) => onSelect(event.target.value)}>
        {[...jobs].reverse().map((job) => (
          <NativeSelectOption key={job.info.id} value={job.info.id}>
            {job.office.jobTitle ?? s.noJob} ({job.office.approval ? s.waitingForYou : job.office.jobFinished ? s.jobStateDone : job.info.connected ? s.jobStateRunning : s.jobStateOff})
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  );
}

/** Takes the job off the screen; asks first while its chat is still working on it. */
export function CloseJob({ job, onClose }: { job: LiveJob; onClose: () => void }) {
  const s = t();
  const [asking, setAsking] = useState(false);
  if (!asking) return <Button onClick={() => (job.office.jobFinished || !job.info.connected ? onClose() : setAsking(true))}>{s.closeJob}</Button>;
  return (
    <span className="flex flex-wrap items-center gap-2 text-[13px]" role="alertdialog" aria-label={s.closeJobAsk}>
      <span>{s.closeJobAsk}</span>
      <Button autoFocus onClick={onClose}>{s.closeJobYes}</Button>
      <Button onClick={() => setAsking(false)}>{s.cancel}</Button>
    </span>
  );
}

/** What a channel has so far, while no job runs in it. */
export function ChannelSummary({ channel, style }: { channel: Channel; style?: CSSProperties }) {
  const s = t();
  return (
    <Panel className="border-2 border-channel-ink" style={style}>
      <Title>{channel.name}</Title>
      <Hint>{s.videoCount(channel.videoCount)}. {channel.connected ? s.youtubeOn : s.youtubeOff}</Hint>
      {channel.videos.length > 0 && (
        <ul className="mt-2.5 text-sm">
          {channel.videos.map((video) => <li key={video.slug} className="flex items-baseline justify-between gap-3 border-t py-2"><span className="wrap-anywhere">{video.title}</span><em className={cn('flex-none text-xs not-italic', video.status === 'uploaded' ? 'font-semibold text-pass' : video.status === 'production' ? 'font-semibold text-work' : 'text-muted-foreground')}>{s.videoStatus[video.status]}</em></li>)}
        </ul>
      )}
    </Panel>
  );
}
