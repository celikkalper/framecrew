import { useEffect, useState, type CSSProperties, type KeyboardEvent, type ReactElement } from 'react';
import { Archive, BellRing, ChevronDown, CircleDashed, Ellipsis, MessageCircle, PanelTop, Plus, Search, Share2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from '@/components/ui/context-menu';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import { ChannelError, deleteChannel, loadRemoved, mediaUrl, removeChannel, restoreChannel, type RemovedChannel } from '../live/liveConnection';
import { generalTab, socialOf, tabsInNeed, tabsNow, workOf, type Channel, type ChannelTab, type Social } from '../live/liveJobs';
import { channelColours } from './channelColours';
import { Actions, Empty, Hint, Notice } from './kit';
import { logos, PlatformLogo } from './PlatformLogo';
import { Sideways } from './Sideways';

function Logo({ channel, name }: { channel: Channel | null; name: string }) {
  const [broken, setBroken] = useState(false);
  if (channel?.logo && !broken) return <img className="size-6 flex-none rounded-sm object-cover" src={mediaUrl(channel.logo)} alt="" onError={() => setBroken(true)} />;
  return <span className={cn('grid size-6 flex-none place-content-center rounded-sm bg-cell text-xs font-bold', channel && 'bg-channel text-white')} aria-hidden="true">{channel ? name.slice(0, 1).toLocaleUpperCase() : <CircleDashed className="size-3.5" />}</span>;
}

const nameOf = (tab: ChannelTab) => tab.channel?.name ?? t().generalTab;
/** Its frame blinks while something in it waits for the user. */
const chip = 'flex min-h-11 flex-none rounded-md border-2 bg-card text-[13px] leading-tight font-semibold transition-colors data-waiting:animate-waiting data-waiting:border-primary data-waiting:ring-2 data-waiting:ring-primary lg:min-h-8';
/** Outlined in the colour of the channel. */
const outline = (tab: ChannelTab) => (tab.channel ? 'border-channel-ink' : 'border-edge');
/** FrameCrew Desktop shows it and opens the chat; a browser has no chat to open. */
const chatClass = 'hidden w-8 flex-none place-content-center hover:bg-foreground hover:text-background in-data-desktop:grid';

function ChatButton({ name, className, onClick }: { name: string; className?: string; onClick: () => void }) {
  const s = t();
  return <button type="button" className={cn(chatClass, className)} data-chat={name} aria-label={s.openChat(name)} title={s.openChat(name)} onClick={onClick}><MessageCircle className="size-3.5" aria-hidden="true" /></button>;
}

/** Waits for the user, works, or has a job whose chat is closed. */
function State({ tab, short }: { tab: ChannelTab; short?: boolean }) {
  const s = t();
  if (tab.waiting) return <span className="flex flex-none items-center gap-1 text-xs font-semibold text-primary-ink"><BellRing className="size-3.5" aria-hidden="true" /><span className={cn(short && 'sr-only')}>{s.waitingForYou}</span></span>;
  if (tab.busy) return <span className="flex flex-none items-center gap-1.5 text-xs font-semibold"><i aria-hidden="true" className="size-2 rounded-full bg-running" /><span className={cn(short && 'sr-only')}>{s.jobStateRunning}</span></span>;
  if (short || !tab.channel) return null;
  return <span className="flex-none text-xs font-normal text-muted-foreground">{tab.running ? s.jobStateOff : tab.channel.youtube || !(tab.channel.instagram ?? tab.channel.tiktok) ? s.videoCount(tab.channel.videoCount) : s.postCount((tab.channel.instagram?.posts ?? 0) + (tab.channel.tiktok?.posts ?? 0))}</span>;
}

const most = 4;
/** The logos of the places a channel publishes to. Those with a side of their own in the office open it. */
function Logos({ tab, onOpen }: { tab: ChannelTab; onOpen: (social: Social) => void }) {
  const s = t();
  const all = tab.channel?.platforms ?? [];
  const shown = all.length > most ? all.slice(0, most - 1) : all;
  return (
    <span className="flex flex-none items-center">
      {shown.map((id) => {
        const social = tab.socials.find((item) => item === id);
        const { name } = logos[id];
        return social
          ? <button key={id} type="button" className="grid w-6 flex-none place-content-center self-stretch rounded-md hover:bg-card" aria-label={s.openPlace(nameOf(tab), name)} title={name} onClick={() => onOpen(social)}><PlatformLogo id={id} /></button>
          : <span key={id} role="img" className="grid w-6 flex-none place-content-center" aria-label={name} title={name}><PlatformLogo id={id} /></span>;
      })}
      {all.length > shown.length && <span className="px-1 text-xs font-semibold text-muted-foreground" title={all.slice(shown.length).map((id) => logos[id].name).join(', ')}>+{all.length - shown.length}</span>}
    </span>
  );
}

interface TabActions { onSelect: (key: string, social?: Social) => void; /** Takes it off the row; its work goes on. */ onClose?: (tab: ChannelTab) => void; onRemove?: (channel: Channel) => void }

type SetUp = 'newChannel' | 'youtube' | 'instagram' | 'tiktok';
/** What can still be set up: the places a channel lacks, and without a channel a new one. */
function setUps({ channel }: ChannelTab, youtube: boolean): SetUp[] {
  if (!channel) return [...(youtube ? ['newChannel' as const] : []), 'instagram', 'tiktok'];
  return [...(channel.connected ? [] : ['youtube' as const]), ...(channel.instagram ? [] : ['instagram' as const]), ...(channel.tiktok ? [] : ['tiktok' as const])];
}
/** Only FrameCrew Desktop that knows `data-command` shows these; it puts the command into the chat's box and sends nothing. */
const setUpClass = 'hidden in-data-[desktop=commands]:flex';
const setUpIcon = (id: SetUp) => (id === 'newChannel' ? <Plus aria-hidden="true" /> : <PlatformLogo id={id} />);
/** FrameCrew Desktop answers only to a real press, so Enter must reach the button itself. */
const pressed = (event: KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') event.stopPropagation(); };

/** What a right click on a channel offers (or a long touch, or the menu key). */
function TabMenu({ tab, open, youtube, onSelect, onClose, onRemove, children }: TabActions & { tab: ChannelTab; /** The office makes YouTube videos. */ youtube: boolean; /** It is the one on screen. */ open?: boolean; children: ReactElement }) {
  const s = t();
  const name = nameOf(tab);
  const missing = setUps(tab, youtube);
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent aria-label={s.channelMenu(name)}>
        {!open && <ContextMenuItem onSelect={() => onSelect(tab.key)}><PanelTop aria-hidden="true" />{s.openTab}</ContextMenuItem>}
        {tab.channel && (
          <ContextMenuItem asChild className="hidden in-data-desktop:flex" onSelect={() => onSelect(tab.key)} onKeyDownCapture={pressed}>
            <button type="button" data-chat={name}><MessageCircle aria-hidden="true" />{s.openChatHere}</button>
          </ContextMenuItem>
        )}
        {tab.socials.map((social) => <ContextMenuItem key={social} onSelect={() => onSelect(tab.key, social)}><PlatformLogo id={social} />{s.openSide(logos[social].name)}</ContextMenuItem>)}
        {missing.map((id) => (
          <ContextMenuItem key={id} asChild className={setUpClass} onSelect={() => onSelect(tab.key)} onKeyDownCapture={pressed}>
            <button type="button" data-chat={tab.channel ? name : ''} data-command={id}>{setUpIcon(id)}{s.setUp[id]}</button>
          </ContextMenuItem>
        ))}
        {!tab.channel && <p className="px-2 py-1 text-xs text-muted-foreground in-data-[desktop=commands]:hidden">{s.newChannelHelp}</p>}
        {onClose && <><ContextMenuSeparator /><ContextMenuItem disabled={tab.waiting > 0} onSelect={() => onClose(tab)}><X aria-hidden="true" /><span>{s.closeTab}<span className="block text-xs font-normal text-muted-foreground">{tab.waiting ? s.closeTabWaits : s.closeTabHelp}</span></span></ContextMenuItem></>}
        {onRemove && tab.channel && <><ContextMenuSeparator /><ContextMenuItem className="text-danger" onSelect={() => onRemove(tab.channel!)}><Archive aria-hidden="true" />{s.removeChannel}…</ContextMenuItem></>}
      </ContextMenuContent>
    </ContextMenu>
  );
}

/** Up and down go from channel to channel; from the search field down into the list. */
function moveInList(event: KeyboardEvent<HTMLElement>) {
  // Keys in the menu of a right click come by here as well.
  if (!['ArrowDown', 'ArrowUp'].includes(event.key) || !event.currentTarget.contains(event.target as Node)) return;
  const stops = [...event.currentTarget.querySelectorAll<HTMLElement>('input, [data-row]')];
  const at = stops.indexOf(document.activeElement as HTMLElement);
  const next = stops[Math.max(0, at) + (event.key === 'ArrowDown' ? 1 : -1)];
  if (next) { event.preventDefault(); next.focus(); }
}

interface PickerProps extends TabActions { youtube: boolean; tabs: ChannelTab[]; current: ChannelTab; colours: Record<string, CSSProperties>; onRemoved?: () => void }

/** The open channel; a click shows all of them, those that need the user first. */
function ChannelPicker({ tabs, current, youtube, colours, onSelect, onClose, onRemove, onRemoved }: PickerProps) {
  const s = t();
  const [open, setOpen] = useState(false);
  const [wanted, setWanted] = useState('');
  const [more, setMore] = useState<string | null>(null);
  const change = (on: boolean) => { setOpen(on); setWanted(''); setMore(null); };
  const plain = (text: string) => text.toLocaleLowerCase(locale()).normalize('NFKD').replace(/\p{M}/gu, '');
  const shown = [...tabs.filter((tab) => !tab.channel), ...tabsInNeed(tabs.filter((tab) => tab.channel))].filter((tab) => plain(nameOf(tab)).includes(plain(wanted.trim())));
  const choose = (key: string, social?: Social) => { change(false); onSelect(key, social); };
  const name = nameOf(current);
  return (
    <Popover open={open} onOpenChange={change}>
      <TabMenu tab={current} open youtube={youtube} onSelect={onSelect} onClose={onClose} onRemove={onRemove}>
        <div className={cn(chip, outline(current))} style={colours[current.key]} data-waiting={current.waiting > 0 || undefined}>
        <PopoverTrigger className="flex min-w-0 max-w-72 items-center gap-1.5 rounded-sm py-0.5 pr-2 pl-1 text-left hover:bg-accent" title={s.pickChannel}>
          <Logo key={current.channel?.logo} channel={current.channel} name={name} /><span className="truncate">{name}</span><State tab={current} short /><ChevronDown className="size-4 flex-none" aria-hidden="true" /><span className="sr-only">, {s.pickChannel}</span>
        </PopoverTrigger>
        {current.channel && <ChatButton name={name} className="rounded-r-sm border-l border-edge" onClick={() => onSelect(current.key)} />}
        </div>
      </TabMenu>
        <PopoverContent className="w-[27rem] p-2" aria-label={s.channels} onKeyDown={moveInList}>
          {tabs.length > 5 && (
            <label className="relative mb-1.5 block"><Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden="true" /><span className="sr-only">{s.findChannel}</span>
              <Input className="pl-8" value={wanted} placeholder={s.findChannel} onChange={(event) => setWanted(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter' && wanted.trim() && shown[0]) choose(shown[0].key); }} />
            </label>
          )}
          {shown.length ? (
            <ul className="-mx-1 max-h-[min(26rem,55dvh)] overflow-y-auto px-1 [scrollbar-width:thin]">
              {shown.map((tab) => (
                <li key={tab.key} style={colours[tab.key]}>
                  <TabMenu tab={tab} open={tab.key === current.key} youtube={youtube} onSelect={choose} onRemove={onRemove && ((channel) => { change(false); onRemove(channel); })}>
                  <div className={cn('flex items-stretch rounded-md hover:bg-accent', tab.key === current.key && 'bg-selected hover:bg-selected')}>
                    <button type="button" data-row aria-current={tab.key === current.key ? 'page' : undefined} className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 text-left text-[13px] font-semibold" onClick={() => choose(tab.key)}>
                      <Logo channel={tab.channel} name={nameOf(tab)} /><span className="min-w-0 flex-1 truncate" title={nameOf(tab)}>{nameOf(tab)}</span><State tab={tab} />
                    </button>
                    <Logos tab={tab} onOpen={(social) => choose(tab.key, social)} />
                    {tab.channel && <ChatButton name={nameOf(tab)} className="rounded-md" onClick={() => choose(tab.key)} />}
                    {onRemove && tab.channel && <button type="button" className="grid w-8 flex-none place-content-center rounded-md hover:bg-foreground hover:text-background" aria-label={s.channelMenu(nameOf(tab))} title={s.channelMenu(nameOf(tab))} aria-expanded={more === tab.key} onClick={() => setMore(more === tab.key ? null : tab.key)}><Ellipsis className="size-4" aria-hidden="true" /></button>}
                  </div>
                  </TabMenu>
                  {onRemove && tab.channel && more === tab.key && <div className="flex justify-end py-1.5"><Button className="text-danger" onClick={() => { change(false); onRemove(tab.channel!); }}><Archive aria-hidden="true" />{s.removeChannel}</Button></div>}
                </li>
              ))}
            </ul>
          ) : <Empty>{s.noSuchChannel}</Empty>}
          <div className="mt-1.5 flex items-center justify-between gap-2 border-t pt-2">
            <span className="px-1.5 text-xs text-muted-foreground">{s.newChannelHelp}</span>
            {onRemoved && <Button className="flex-none" onClick={() => { change(false); onRemoved(); }}>{s.removedChannels}</Button>}
          </div>
        </PopoverContent>
    </Popover>
  );
}

const sideClass = 'flex h-full items-center gap-1.5 rounded-sm px-3 text-[13px] font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground aria-[current]:bg-selected aria-[current]:text-foreground data-waiting:animate-waiting data-waiting:text-foreground data-waiting:ring-2 data-waiting:ring-primary';
const sideGroup = 'flex h-11 flex-none items-center gap-1 rounded-md border border-edge bg-card p-1 lg:h-9';

/** The two parts of the open channel, YouTube and social media, and there Instagram and TikTok. With only one place there is nothing to choose, so no tab. */
function Places({ tab, selected, onSelect }: { tab: ChannelTab; selected: Social | null; onSelect: (social: Social) => void }) {
  const s = t();
  const { channel, socials } = tab;
  if (!channel) return null;
  const help = { youtube: s.addYouTube, instagram: s.addInstagram, tiktok: s.addTikTok };
  const missing = setUps(tab, true).filter((id) => id !== 'newChannel');
  const posts = socials.filter((social) => social !== 'youtube');
  const both = socials.includes('youtube') && posts.length > 0;
  const waits = (among: Social[]) => tab.jobs.some((job) => job.office.approval && among.includes(socialOf(job)));
  const choice = (name: string, among: Social[], logo: ReactElement | null) => {
    const open = selected !== null && among.includes(selected);
    const waiting = waits(among) && !open;
    // The one that waits for the user opens first.
    return <button key={name} type="button" className={sideClass} aria-label={waiting ? `${name}, ${s.waitingForYou}` : undefined} aria-current={open ? 'page' : undefined} data-waiting={waiting || undefined} onClick={() => { if (!open) onSelect(among.find((social) => waits([social])) ?? among[0]!); }}>{logo}{name}</button>;
  };
  const logoOf = (social: Social) => choice(logos[social].name, [social], <PlatformLogo id={social} />);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {both && <div role="group" aria-label={s.sides} className={sideGroup}>{logoOf('youtube')}{choice(s.socialMedia, posts, <Share2 className="size-4" aria-hidden="true" />)}</div>}
      {posts.length > 1 && (!both || (selected !== null && selected !== 'youtube')) && <div role="group" aria-label={s.socialMedia} className={sideGroup}>{posts.map(logoOf)}</div>}
      {missing.length > 0 && (
        <Popover>
          <PopoverTrigger asChild><Button size="icon-sm" variant="ghost" className="bg-card" aria-label={s.addPlace} title={s.addPlace}><Plus aria-hidden="true" /></Button></PopoverTrigger>
          <PopoverContent aria-label={s.addPlace}>
            <ul className="grid gap-2.5">{missing.map((id) => (
              <li key={id}>
                <strong className="flex items-center gap-1.5 font-semibold in-data-[desktop=commands]:hidden"><PlatformLogo id={id} />{logos[id].name}</strong><span className="text-[13px] text-muted-foreground in-data-[desktop=commands]:hidden">{help[id]}</span>
                <Button className={cn(setUpClass, 'w-full justify-start')} data-chat={channel.name} data-command={id}><PlatformLogo id={id} />{s.setUp[id]}</Button>
              </li>
            ))}</ul>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

const small = 'gap-3 bg-card p-5 text-sm sm:max-w-md';
const why = (error: unknown) => { const { failed } = t(); return failed[(error instanceof ChannelError ? error.reason : 'other') as keyof typeof failed] ?? failed.other; };

function RemoveDialog({ channel, onClose, onDone }: { channel: Channel; onClose: () => void; onDone: () => void }) {
  const s = t();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remove = () => {
    setBusy(true); setError(null);
    removeChannel(channel.slug).then(onDone, (problem) => { setError(why(problem)); setBusy(false); });
  };
  return (
    <Dialog open onOpenChange={(on) => { if (!on) onClose(); }}>
      <DialogContent showCloseButton={false} className={small}>
        <DialogTitle className="text-lg leading-tight font-bold wrap-anywhere">{s.removeAsk(channel.name)}</DialogTitle>
        <DialogDescription>{s.removeHelp}</DialogDescription>
        {channel.instagram && <Hint className="mt-0">{s.removeInstagram}</Hint>}
        {error && <Notice error className="mt-0" role="alert">{error}</Notice>}
        <Actions className="mt-1 justify-end"><Button autoFocus onClick={onClose}>{s.cancel}</Button><Button className="text-danger" disabled={busy} onClick={remove}>{s.closeJobYes}</Button></Actions>
      </DialogContent>
    </Dialog>
  );
}

const sizeText = (bytes: number) => new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(bytes >= 1e9 ? bytes / 1e9 : bytes / 1e6) + (bytes >= 1e9 ? ' GB' : ' MB');

function RemovedDialog({ onClose, onRestored }: { onClose: () => void; onRestored: (slug: string) => void }) {
  const s = t();
  const [list, setList] = useState<RemovedChannel[] | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = () => loadRemoved().then(setList, (problem) => setError(why(problem)));
  useEffect(() => { void load(); }, []);
  const act = (work: Promise<void>, done?: () => void) => {
    setBusy(true); setError(null);
    work.then(() => { setAsking(null); if (done) done(); else return load(); }, (problem) => setError(why(problem))).finally(() => setBusy(false));
  };
  return (
    <Dialog open onOpenChange={(on) => { if (!on) onClose(); }}>
      <DialogContent aria-describedby={undefined} className={cn(small, 'max-h-[85dvh] overflow-y-auto sm:max-w-lg')}>
        <DialogTitle className="text-lg font-bold">{s.removedChannels}</DialogTitle>
        {error && <Notice error className="mt-0" role="alert">{error}</Notice>}
        {!list ? !error && <Empty>{s.reading}</Empty> : !list.length ? <Empty>{s.noneRemoved}</Empty> : (
          <ul>
            {list.map(({ slug, name, videoCount, bytes, removedAt }) => (
              <li key={slug} className="border-t py-3 first:border-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-40 flex-1"><strong className="block font-semibold wrap-anywhere">{name}</strong><span className="text-xs text-muted-foreground">{[s.videoCount(videoCount), bytes === null ? null : sizeText(bytes), removedAt && new Date(removedAt).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })].filter(Boolean).join(' · ')}</span></span>
                  {asking !== slug && <><Button disabled={busy} onClick={() => act(restoreChannel(slug), () => onRestored(slug))}>{s.restoreChannel}</Button><Button className="text-danger" disabled={busy} onClick={() => setAsking(slug)}>{s.deleteForGood}</Button></>}
                </div>
                {asking === slug && (
                  <div role="alertdialog" aria-label={s.deleteAsk(name)} className="mt-2.5 rounded-lg border border-danger p-3">
                    <p className="text-[13px]">{s.deleteAsk(name)}</p>
                    <Actions className="justify-end"><Button autoFocus onClick={() => setAsking(null)}>{s.cancel}</Button><Button className="text-danger" disabled={busy} onClick={() => act(deleteChannel(slug))}>{s.deleteForGood}</Button></Actions>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface Props { tabs: ChannelTab[]; current: ChannelTab; /** The place on screen; none while the calendar or the statistics are open. */ social: Social | null; canRemove: boolean; /** The office makes YouTube videos. */ youtube: boolean; onSelect: (channel: string | null, social?: Social) => void }

/** The open channel, where it publishes, and the other channels only while something goes on in them: as wide with fifty channels as with two. */
export function ChannelBar({ tabs, current, social, canRemove, youtube, onSelect }: Props) {
  const s = t();
  const [removing, setRemoving] = useState<Channel | null>(null);
  const [showRemoved, setShowRemoved] = useState(false);
  const colours = channelColours(tabs.flatMap((tab) => tab.channel ?? []));
  /** Tabs the user closed, with the work they had then. */
  const [closed, setClosed] = useState<Record<string, string>>({});
  const now = tabsNow(tabs, current.key, closed);
  const select: TabActions['onSelect'] = (key, next) => { setClosed(({ [key]: _open, ...rest }) => rest); onSelect(key, next); };
  const close = (tab: ChannelTab) => {
    setClosed((all) => ({ ...all, [tab.key]: workOf(tab) }));
    // After the one on screen no channel is open.
    if (tab.key === current.key) onSelect(generalTab);
  };
  const manage: Partial<PickerProps> = canRemove ? { onRemove: setRemoving, onRemoved: () => setShowRemoved(true) } : {};
  return (
    <nav aria-label={s.channels} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 p-1">
      <ChannelPicker tabs={tabs} current={current} youtube={youtube} colours={colours} onSelect={select} onClose={current.channel && tabs.some((tab) => tab.key === generalTab) ? close : undefined} {...manage} />
      <Places tab={current} selected={social} onSelect={(next) => select(current.key, next)} />
      {now.length > 0 && (
        <div className="flex min-w-60 flex-1 items-center gap-2">
          <span className="flex-none text-xs font-medium">{s.rightNow}</span>
          <div className="min-w-0 flex-1"><Sideways className="gap-1.5 p-1">
            {now.map((tab) => (
              <TabMenu key={tab.key} tab={tab} youtube={youtube} onSelect={select} onClose={close} onRemove={manage.onRemove}><div className={cn(chip, outline(tab), 'max-w-80')} style={colours[tab.key]} data-waiting={tab.waiting > 0 || undefined}>
                <button type="button" className="flex min-w-0 items-center gap-1.5 rounded-sm py-0.5 pr-2 pl-1 text-left hover:bg-accent" onClick={() => select(tab.key)}><Logo channel={tab.channel} name={nameOf(tab)} /><span className="truncate" title={nameOf(tab)}>{nameOf(tab)}</span><State tab={tab} /></button>
                {tab.channel && <ChatButton name={nameOf(tab)} className="rounded-r-sm border-l border-edge" onClick={() => select(tab.key)} />}
              </div></TabMenu>
            ))}
          </Sideways></div>
        </div>
      )}
      {removing && <RemoveDialog channel={removing} onClose={() => setRemoving(null)} onDone={() => { if (removing.slug === current.key) onSelect(null); setRemoving(null); }} />}
      {showRemoved && <RemovedDialog onClose={() => setShowRemoved(false)} onRestored={(slug) => { setShowRemoved(false); onSelect(slug); }} />}
    </nav>
  );
}
