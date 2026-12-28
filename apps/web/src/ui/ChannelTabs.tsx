import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { BellRing, CalendarDays, ChartLine, CircleCheck, CircleDashed, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { cn } from '@/lib/utils';
import { calendarTab, generalTab, statisticsTab, type Channel, type ChannelTab, type LiveJob } from '../live/liveJobs';
import { mediaUrl, type Platform } from '../live/liveConnection';
import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import { channelColours } from './channelColours';
import { Hint, Panel, Title } from './kit';
import { Sideways } from './Sideways';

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

const initial = 'grid size-6 flex-none place-content-center rounded-sm bg-cell text-xs font-bold';
/** Small like a badge; taller where a finger has to hit it. Its frame blinks while something in it waits for the user. */
const tabClass = 'flex min-h-11 max-w-64 flex-none rounded-md border-2 text-[13px] leading-tight font-semibold transition-colors has-[>button:first-child:hover]:bg-accent data-waiting:animate-waiting data-waiting:border-primary data-waiting:ring-2 data-waiting:ring-primary lg:min-h-8';
/** Outlined in the colour of the channel; the open one is tinted with it as well. */
const channelClass = 'border-channel-ink bg-card has-[>[aria-current]]:bg-[color-mix(in_srgb,var(--channel)_24%,var(--card))]';
/** FrameCrew Desktop shows it and opens the chat; a browser has no chat to open. */
const chatClass = 'hidden w-8 flex-none place-content-center rounded-r-sm border-l border-edge hover:bg-foreground hover:text-background in-data-desktop:grid';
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

function Logo({ channel, name }: { channel: Channel | null; name: string }) {
  const [broken, setBroken] = useState(false);
  if (channel?.logo && !broken) return <img className="size-6 flex-none rounded-sm object-cover" src={mediaUrl(channel.logo)} alt="" onError={() => setBroken(true)} />;
  return <span className={cn(initial, channel && 'bg-channel text-white')} aria-hidden="true">{channel ? name.slice(0, 1).toLocaleUpperCase() : '+'}</span>;
}

/** One tab per channel folder, with what is going on in it. */
export function ChannelTabs({ tabs, selected, onSelect }: { tabs: ChannelTab[]; selected: string; onSelect: (key: string) => void }) {
  const s = t();
  const current = useRef<HTMLButtonElement>(null);
  const colour = channelColours(tabs.flatMap((tab) => tab.channel ?? []));
  useEffect(() => { current.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [selected]);
  return (
    <nav aria-label={s.channels}><Sideways className="gap-1.5 p-1">
      {tabs.map((tab) => {
        const name = tab.channel?.name ?? s.generalTab;
        const state = tab.waiting ? s.waitingForYou : tab.running ? s.jobStateRunning : tab.key === generalTab ? '' : s.videoCount(tab.channel?.videoCount ?? 0);
        const active = tab.key === selected;
        return (
          <div key={tab.key} className={cn(tabClass, tab.channel ? channelClass : 'border-edge bg-card has-[>[aria-current]]:bg-selected')} style={colour[tab.key]} data-waiting={tab.waiting > 0 || undefined}>
            <button ref={active ? current : undefined} type="button" className="flex min-w-0 items-center gap-1.5 rounded-sm py-0.5 pr-2 pl-1 text-left" aria-current={active ? 'page' : undefined}
              title={state ? `${name}: ${state}` : name} onClick={() => onSelect(tab.key)}>
              <Logo channel={tab.channel} name={name} />
              <span className="truncate">{name}</span>
              {tab.waiting > 0 ? <BellRing className="size-3.5 flex-none text-primary-ink" aria-hidden="true" /> : tab.running && <i aria-hidden="true" className="size-2 flex-none rounded-full bg-running" />}
              {state && <span className="sr-only">, {state}</span>}
            </button>
            {tab.channel && <button type="button" className={chatClass} data-chat={name} aria-label={s.openChat(name)} title={s.openChat(name)} onClick={() => onSelect(tab.key)}><MessageCircle className="size-3.5" aria-hidden="true" /></button>}
          </div>
        );
      })}
    </Sideways></nav>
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
