import { useEffect, useState, type CSSProperties } from 'react';
import { Camera } from 'lucide-react';
import { cn } from '@/lib/utils';
import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import { loadCalendar, mediaUrl, type CalendarData, type CalendarItem } from '../live/liveConnection';
import type { Channel } from '../live/liveJobs';
import { logos } from './PlatformLogo';
import { postGroups } from './posts';
import { whyNot } from './whyNot';
import { Hint, Notice, Panel, Title } from './kit';

const load = () => loadCalendar();
const when = (at: string) => new Date(at).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function Post({ item }: { item: CalendarItem }) {
  const s = t().calendar;
  const bad = item.status === 'notPosted';
  const status = item.status === 'ready' ? t().social.ready : s.status[item.status];
  const title = <span className="line-clamp-2 text-[13px] font-semibold wrap-anywhere">{item.title}</span>;
  return (
    <li className="flex items-center gap-3 border-t py-2">
      {item.cover ? <img src={mediaUrl(item.cover)} alt="" loading="lazy" className="size-11 flex-none rounded-md object-cover" /> : <span className="grid size-11 flex-none place-content-center rounded-md bg-cell text-muted-foreground"><Camera className="size-4" aria-hidden="true" /></span>}
      <span className="min-w-0 flex-1">
        {item.url ? <a className="hover:underline" href={item.url} target="_blank" rel="noreferrer">{title}</a> : title}
        <span className="block text-xs text-muted-foreground">{[item.format && s.format[item.format], item.at && when(item.at)].filter(Boolean).join(' · ')}</span>
        {bad && <span className="block text-xs text-danger">{whyNot(item)}</span>}
      </span>
      <em className={cn('flex-none text-xs font-semibold not-italic', bad ? 'text-danger' : item.status === 'published' ? 'text-pass' : ['production', 'scheduled', 'inbox'].includes(item.status) ? 'text-work' : 'text-muted-foreground')}>{status}</em>
    </li>
  );
}

const profileOf = { instagram: 'https://www.instagram.com/', tiktok: 'https://www.tiktok.com/@' };

/** The channel's Instagram or TikTok: its account, what goes out next, what is being made and what is out. Read from the same calendar as the calendar view. */
export function SocialPanel({ channel, social, version, source = load, style }: { channel: Channel; social: 'instagram' | 'tiktok'; /** Changes when something in the channel folders did. */ version: unknown; source?: () => Promise<CalendarData>; style?: CSSProperties }) {
  const s = t().social;
  const [items, setItems] = useState<CalendarItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let left = false;
    const read = () => source().then((calendar) => { if (!left) { setItems(calendar.items.filter((item) => item.channel === channel.slug && item.kind === social)); setFailed(false); } }, () => { if (!left) setFailed(true); });
    void read();
    const again = setInterval(() => { if (!document.hidden) void read(); }, 30_000);
    return () => { left = true; clearInterval(again); };
  }, [channel.slug, social, version, source]);
  const username = channel[social]?.username;
  const groups = postGroups(items ?? []);
  return (
    <Panel className="border-2 border-channel-ink" style={style}>
      <Title>{channel.name} · {logos[social].name}</Title>
      <Hint>{username ? <a className="font-semibold text-foreground hover:underline" href={`${profileOf[social]}${encodeURIComponent(username)}`} target="_blank" rel="noreferrer">@{username}</a> : s[social].notConnected}</Hint>
      {failed && <Notice error role="alert">{t().calendar.loadFailed}</Notice>}
      {groups.map(({ id, items: posts }) => <section key={id} className="mt-3.5"><h3 className="mb-1.5 text-[13px] font-semibold text-muted-foreground">{s.groups[id]}</h3><ul>{posts.map((item) => <Post key={item.id} item={item} />)}</ul></section>)}
      {items?.length === 0 && <Hint>{s.empty}</Hint>}
      <Hint className="mt-3">{s[social].help(channel.youtube)}</Hint>
    </Panel>
  );
}
