import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Box, CalendarDays, ChartLine, LayoutGrid, Moon, Palette, ScrollText, Sun } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { TabsContent } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { applyEvent, createOfficeState } from './domain/officeState';
import { applyLive, calendarTab, createLiveOffice, lobbyId, onScreen, socialsOf, statisticsTab, type Channel, type ChannelTab, type Choice, type LiveJob, type Social } from './live/liveJobs';
import { commandsFor, placesOf, teamsFor, withoutYouTube, type Work } from './live/sides';
import { WorkChoice, WorkLine } from './ui/WorkChoice';
import { CalendarView } from './ui/CalendarView';
import { StatisticsView } from './ui/StatisticsView';
import { channelColours } from './ui/channelColours';
import { ChannelBar } from './ui/ChannelBar';
import { SocialPanel } from './ui/SocialPanel';
import { ChannelSummary, CloseJob, JobPicker, platformNames, ToolBadge, ViewButtons } from './ui/ChannelTabs';
import { canUseLive, closeJob, connectLive, loadConfig, saveLanguage, sendDecision, type LiveStatus } from './live/liveConnection';
import type { OfficeState } from './domain/officeState';
import { SampleRunner } from './domain/sampleRunner';
import { sampleChannels, sampleJobChannel, sampleSource } from './domain/sampleChannels';
import { sampleStatisticsSource } from './domain/sampleStatistics';
import type { AgentId, ApprovalDecision, DepartmentId, TimedEvent } from './domain/types';
import type { TimeOfDay } from './scene/theme';
import { AgentDetail } from './ui/AgentDetail';
import { ApprovalCard } from './ui/ApprovalCard';
import { NewJob, PromptSummary, type StartRequest } from './ui/NewJob';
import { PromptPanel } from './ui/PromptPanel';
import { MediaPanel, useMedia } from './ui/MediaPanel';
import { VersionsPanel } from './ui/VersionsPanel';
import { livePromptStore, localPromptStore, type PromptState } from './prompts/promptStore';
import { Actions, Hint, Notice, Panel, Segmented, Tabbed, Title } from './ui/kit';
import { DepartmentList, Feed, SimpleOffice, StageStrip } from './ui/Panels';
import { Logo } from './ui/Logo';
import { LookPicker } from './ui/LookPicker';
import { wear } from './looks';
import { useLook } from './useLook';
import { WorkBar } from './ui/WorkBar';
import { getLang, setLang, type Lang } from './i18n/lang';
import { sayProfile, t } from './i18n/strings';

function LiveWelcome({ finished, channel, side, work, unchosen, canChange, prompts, onOpenPrompts }: { finished: boolean; channel: Channel | null; /** The side that is open: only its commands are shown. */ side: Social; work: Work | null; /** There are channels, and none is open. */ unchosen: boolean; /** With a YouTube channel in the office the answer no longer changes anything. */ canChange: boolean; prompts: PromptState; onOpenPrompts: () => void }) {
  const s = t();
  const [changing, setChanging] = useState(false);
  // A new, empty office asks first what it is for.
  if (changing || (!channel && !work)) return <WorkChoice current={work} onDone={changing ? () => setChanging(false) : undefined} />;
  const youtube = channel ? side === 'youtube' : placesOf(work).includes('youtube');
  return (
    <Panel>
      <Title>{finished ? s.jobDone : s.liveReady}</Title>
      <Hint>{s.liveHelp}</Hint>
      {unchosen && <Hint>{s.noneChosenHelp}</Hint>}
      {work && canChange && <WorkLine work={work} onChange={() => setChanging(true)} />}
      {youtube && <PromptSummary state={prompts} onOpen={onOpenPrompts} />}
      <Hint>{s.youCanType}</Hint>
      <ul className="mt-2.5 grid gap-2 @xl:grid-cols-2">
        {commandsFor(s.commands, { channel, social: side, work }).map(([command, meaning]) => <li key={command} className="grid content-start rounded-lg border bg-cell px-3 py-2"><code className="font-sans text-[13px] font-semibold">{command}</code><span className="text-[13px] text-muted-foreground">{meaning}</span></li>)}
      </ul>
    </Panel>
  );
}

const OfficeScene = lazy(() => import('./scene/OfficeScene').then((module) => ({ default: module.OfficeScene })));

const narrowQuery = '(max-width: 959px)';
function useNarrow() {
  const query = narrowQuery;
  const [narrow, setNarrow] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const list = matchMedia(query);
    const change = () => setNarrow(list.matches);
    list.addEventListener('change', change);
    return () => list.removeEventListener('change', change);
  }, []);
  return narrow;
}

function canRender3d() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

const reducer = (state: OfficeState, event: TimedEvent): OfficeState => applyEvent(state, event);
/** The chosen channel and job are in the address, so two browser tabs can show two channels. */
const fromAddress = (): Choice => { const hash = new URLSearchParams(location.hash.slice(1)); const social = hash.get('social'); return { channel: hash.get('channel'), job: hash.get('job'), social: social === 'youtube' || social === 'instagram' || social === 'tiktok' ? social : null }; };
const initialTime = (): TimeOfDay => (new Date().getHours() >= 7 && new Date().getHours() < 19 ? 'day' : 'night');

const emptyOffice = createOfficeState();
const noJobs: LiveJob[] = [];

export function App() {
  const [sampleOffice, dispatchSample] = useReducer(reducer, undefined, createOfficeState);
  const [liveAll, dispatchLive] = useReducer(applyLive, undefined, createLiveOffice);
  const [choice, setChoice] = useState<Choice>(fromAddress);
  const calendarOpen = choice.channel === calendarTab;
  const statisticsOpen = choice.channel === statisticsTab;
  const overview = calendarOpen || statisticsOpen;
  /** What was open before the calendar or the statistics: its channel stays in the bar, and closing them goes back to it. */
  const before = useRef<Choice>({ channel: null, job: null });
  if (!overview) before.current = choice;
  const place: Choice = overview ? { channel: before.current.channel, job: null } : choice;
  const screen = onScreen(liveAll, place);
  const { job: liveJob, office: liveOffice } = screen;
  const runner = useMemo(() => new SampleRunner(dispatchSample), []);
  const [liveStatus, setLiveStatus] = useState<LiveStatus>('off');
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const live = liveStatus === 'live';
  const restartSample = useRef<(() => void) | null>(null);
  const [lang, setLangState] = useState<Lang>(getLang);
  const changeLang = (next: Lang) => {
    setLang(next);
    setLangState(next);
    if (liveStatus === 'live') void saveLanguage(next).catch(() => {});
    // A running sample job was written in the old language; start it again in the new one.
    if (!live && sampleOffice.jobTitle && !sampleOffice.jobFinished) restartSample.current?.();
  };
  // The demo shows made-up channels. A page of this computer that waits for its office does not: its real channels come back in a moment.
  const demo = !live && !canUseLive();
  const demoChannels = useMemo(() => (demo ? sampleChannels() : []), [demo, lang]);
  const demoTabs = demoChannels.map((channel): ChannelTab => { const own = channel.slug === sampleJobChannel; return { key: channel.slug, channel, jobs: [], waiting: own && sampleOffice.approval ? 1 : 0, running: own && sampleOffice.jobTitle !== null && !sampleOffice.jobFinished, busy: own && sampleOffice.jobTitle !== null && !sampleOffice.jobFinished, socials: socialsOf(channel) }; });
  const tabs = demo ? demoTabs : screen.tabs;
  const channelTab = demo ? demoTabs.find((item) => item.key === place.channel) ?? demoTabs[0]! : screen.tab;
  const social = !demo ? screen.social : place.social && channelTab.socials.includes(place.social) ? place.social : 'youtube';
  /** Instagram or TikTok, when that side of a channel is open. */
  const posts = social !== 'youtube' && channelTab.channel ? social : null;
  const showChannels = live || demo;
  /** A demo channel without the sample job: an empty office and its list of videos. */
  const quiet = demo && (channelTab.key !== sampleJobChannel || posts !== null);
  const office = live ? liveOffice : quiet ? emptyOffice : sampleOffice;
  /** An office for Instagram or TikTok alone: its screen has no word about YouTube. */
  const noYouTube = live && withoutYouTube(liveAll.channels, liveAll.work);
  sayProfile(noYouTube);
  /** The places the screen is about now; the teams go by it, and the commands in the chat of FrameCrew Desktop. */
  const places: Social[] = channelTab.channel ? [social] : placesOf(live ? liveAll.work ?? (noYouTube ? 'social' : null) : null);
  const shownTeams = teamsFor(places, office);
  const placesText = live && overview ? (noYouTube ? 'instagram tiktok' : '') : live ? (channelTab.channel ? [social, ...(channelTab.channel.youtube ? ['videos'] : [])] : places).join(' ') : '';

  useEffect(() => {
    if (!canUseLive()) return;
    return connectLive({
      onStatus: setLiveStatus,
      onMessage: dispatchLive,
    });
  }, []);
  useEffect(() => {
    if (liveStatus !== 'live') return;
    loadConfig().then((config) => {
      if (config.language === 'tr' || config.language === 'en') { setLang(config.language); setLangState(config.language); }
    }).catch(() => {});
  }, [liveStatus]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const waitingCount = live ? tabs.reduce((sum, item) => sum + item.waiting, 0) : 0;
  const officeName = platformNames[liveAll.platform];
  const channelTitle = channelTab.channel?.name;
  useEffect(() => {
    const about = live ? [officeName, channelTitle].filter(Boolean).join(' · ') : '';
    document.title = `${waitingCount ? `(${waitingCount}) ` : ''}${about ? `${about} · ` : ''}${t().appName}`;
  }, [lang, live, officeName, channelTitle, waitingCount]);
  // FrameCrew Desktop puts this name into the commands of its chat.
  useEffect(() => { document.documentElement.dataset.channel = (live && !overview && channelTitle) || ''; }, [live, overview, channelTitle]);
  useEffect(() => { document.documentElement.dataset.places = placesText; }, [placesText]);
  useEffect(() => {
    const change = () => setChoice(fromAddress());
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  const s = t();
  const [time, setTime] = useState<TimeOfDay>(initialTime);
  const has3d = useMemo(canRender3d, []);
  const [simple, setSimple] = useState(!has3d);
  const [tab, setTab] = useState<'departments' | 'feed' | 'media'>('departments');
  const [focus, setFocus] = useState<DepartmentId | null>(null);
  const [selected, setSelected] = useState<AgentId | null>(null);
  const panel = useRef<HTMLElement>(null);
  const [view, setView] = useState<'office' | 'prompts' | 'versions'>('office');
  const emptyPrompts: PromptState = { items: [], activeId: null };
  const [samplePrompts, setSamplePrompts] = useState<PromptState>(emptyPrompts);
  const [livePrompts, setLivePrompts] = useState<PromptState>(emptyPrompts);
  const promptStore = live ? livePromptStore : localPromptStore;
  const prompts = live ? livePrompts : samplePrompts;
  const setPrompts = live ? setLivePrompts : setSamplePrompts;
  const narrow = useNarrow();
  const [showUpdate, setShowUpdate] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [choosingLook, setChoosingLook] = useState(false);
  const look = useLook();
  /** Brings the panel into view: it scrolls on its own beside the scene, with the page on small screens. */
  const showPanel = () => {
    if (matchMedia(narrowQuery).matches) requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }));
    else panel.current?.scrollTo({ top: 0 });
  };
  const calm = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  useEffect(() => () => runner.stop(), [runner]);
  useEffect(() => { promptStore.load().then(setPrompts).catch(() => {}); }, [live]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { document.documentElement.dataset.time = time; wear(document.documentElement.style, look, time); }, [time, look]);
  useEffect(() => { if (live && liveOffice.jobTitle && !liveOffice.jobFinished) setTab('feed'); }, [live, liveOffice.jobKind, liveOffice.jobFinished]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!office.approval) return;
    setSelected(null);
    setView('office');
    showPanel();
  }, [office.approval]); // eslint-disable-line react-hooks/exhaustive-deps

  const [lastJob, setLastJob] = useState<StartRequest>({ kind: 'video', prompt: null });
  const start = (request: StartRequest) => {
    setLastJob(request);
    setSelected(null); setFocus(null); setTab('feed');
    void runner.start(request.kind, request.prompt);
  };
  restartSample.current = () => start(lastJob);
  const openPrompts = () => { setSelected(null); setView('prompts'); setMenuOpen(false); showPanel(); };
  const openAgent = (id: AgentId) => { setView('office'); setSelected(id); showPanel(); };
  const openApproval = () => { setSelected(null); setFocus(null); setView('office'); showPanel(); };
  const choose = (next: Choice) => {
    history.replaceState(null, '', `#${new URLSearchParams(Object.entries(next).filter(([, value]) => value) as [string, string][])}`);
    setChoice(next); setSelected(null); setFocus(null); setView('office'); setDecisionError(null);
    if (!narrow) panel.current?.scrollTo({ top: 0 });
  };
  /** The button of the open view closes it again; `null` is the office itself. */
  const toggleView = (key: string | null) => choose(key === null || key === choice.channel ? before.current : { channel: key, job: null });
  /** A new channel's job begins without one; when it gets its folder, the screen goes along. */
  const watched = useRef<string | null>(null);
  const noneOpen = live && !overview && !channelTab.channel;
  const shownJob = noneOpen ? liveJob?.info.id ?? null : null;
  const movedTo = noneOpen ? tabs.find((item) => item.channel && item.jobs.some((job) => job.info.id === watched.current))?.key : undefined;
  useEffect(() => {
    if (movedTo) choose({ channel: movedTo, job: watched.current });
    // The calendar and the statistics only lie over it.
    if (!overview) watched.current = movedTo ? null : shownJob;
  }, [shownJob, movedTo, overview]); // eslint-disable-line react-hooks/exhaustive-deps
  const decide = (decision: ApprovalDecision) => {
    const approval = office.approval!;
    if (!live) return runner.decide(approval.id, decision);
    setDecisionError(null);
    sendDecision(approval.id, decision).catch((error: Error) => setDecisionError(error.message));
  };
  const approvalCard = office.approval && (
    <>
      <ApprovalCard key={office.approval.id} approval={office.approval} jobTitle={office.jobTitle ?? ''} silent={live && liveJob?.info.silent} onDecide={decide} />
      {decisionError && <Notice error className="mt-0 px-1" role="alert">{decisionError} {s.decisionFailed}</Notice>}
    </>
  );

  /** On a wide screen the 3D office is small with the teams below it; what happens gets the wide panel beside it. */
  const beside = !simple && !narrow;
  const found = useMedia(live, liveJob?.info.id ?? null, channelTab.channel?.slug ?? null, office.jobTitle !== null && !office.jobFinished);
  const media = liveJob ? found : found.filter((item) => (posts ? item.file.includes(`/${posts}/`) : !/\/(instagram|tiktok)\//.test(item.file)));
  const colour = channelColours(tabs.flatMap((item) => item.channel ?? []))[channelTab.key];
  const teams = <DepartmentList office={office} teams={shownTeams} focus={focus} onFocus={setFocus} onSelect={openAgent} />;

  return (
    <div className={cn('group/app flex min-h-dvh flex-col gap-3 pb-[calc(76px+env(safe-area-inset-bottom))] lg:grid lg:h-dvh lg:min-h-0 lg:grid-rows-[auto_minmax(0,1fr)] lg:gap-0 lg:pb-0', beside ? 'lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : 'lg:grid-cols-[minmax(0,1fr)_clamp(360px,29.5vw,560px)]')} data-waiting={office.approval !== null && !(showChannels && overview)}>
      <div className="sticky top-0 z-40 grid gap-2 border-b bg-background px-3 pt-[calc(8px+env(safe-area-inset-top))] pb-2 lg:relative lg:col-span-full lg:border-0 lg:px-4 lg:pt-2.5">
        <header className="flex flex-wrap items-center gap-2">
          <h1 className="flex items-center gap-2 text-lg font-bold tracking-tight"><Logo className="size-7 flex-none" />{s.appName}</h1>
          {live
            ? <ToolBadge platform={liveAll.platform} connected={liveAll.clients.length > 0} />
            : <span className="rounded-sm border bg-card px-2 py-1 text-xs font-medium text-muted-foreground">{s.sampleData}</span>}
          <Button className="ml-auto border-edge lg:hidden" aria-expanded={menuOpen} aria-controls="menu" onClick={() => setMenuOpen(!menuOpen)}>{s.menu}</Button>
          {showChannels && <ViewButtons className="lg:ml-auto" selected={overview ? choice.channel : null} onSelect={toggleView} />}
          <div id="menu" className={cn(!showChannels && 'lg:ml-auto', 'w-full flex-wrap items-center gap-2 [&_[data-slot=button]]:border-edge [&_[data-slot=toggle-group]]:border-edge lg:[&_[data-slot=button]:not([aria-pressed=true])]:bg-card lg:flex lg:w-auto', menuOpen ? 'flex' : 'hidden')}>
            {/* Not `icon-sm`: FrameCrew Desktop gives its buttons in this row the classes of the first one. */}
            <Button className="relative" style={{ aspectRatio: 1, padding: 0, display: noYouTube ? 'none' : undefined }} title={s.masterPrompt} aria-label={prompts.activeId ? `${s.masterPrompt}, ${s.promptChosen}` : s.masterPrompt} aria-pressed={view === 'prompts'} onClick={() => (view === 'prompts' ? setView('office') : openPrompts())}>
              <ScrollText aria-hidden="true" />
              {prompts.activeId && <span className="absolute -top-1 -right-1 size-2.5 rounded-full border-2 border-background bg-[#2fa583]" aria-hidden="true" />}
            </Button>
            <Button size="icon-sm" title={time === 'day' ? s.toNight : s.toDay} aria-label={time === 'day' ? s.toNight : s.toDay} onClick={() => setTime(time === 'day' ? 'night' : 'day')}>{time === 'day' ? <Moon /> : <Sun />}</Button>
            {/* The desktop app has this in its own settings. */}
            <Button size="icon-sm" className="in-data-desktop:hidden" title={s.look} aria-label={s.look} onClick={() => setChoosingLook(true)}><Palette /></Button>
            {has3d && <Button size="icon-sm" title={simple ? s.view3d : s.viewSimple} aria-label={simple ? s.view3d : s.viewSimple} onClick={() => setSimple(!simple)}>{simple ? <Box /> : <LayoutGrid />}</Button>}
            <Segmented label={s.languageLabel} value={lang} onChange={changeLang} options={[['tr', 'TR'], ['en', 'EN']] as const} />
            <a className="px-1 py-2 text-xs font-semibold opacity-80 hover:underline hover:opacity-100" href={`https://github.com/celikkalper/framecrew/releases/tag/v${__APP_VERSION__}`} target="_blank" rel="noreferrer" title={s.versionHint}>{s.officeVersion(__APP_VERSION__)}</a>
            {live && liveAll.news.newVersion && <Button id="new-version" variant="strong" onClick={() => { setShowUpdate(true); setSelected(null); setView('office'); setMenuOpen(false); showPanel(); }}>{s.newVersion(liveAll.news.newVersion)}</Button>}
          </div>
        </header>
        {choosingLook && <LookPicker time={time} onClose={() => setChoosingLook(false)} />}
        {showChannels && <div className={cn(overview && 'max-lg:hidden')}><ChannelBar tabs={tabs} current={tabs.find((item) => item.key === channelTab.key) ?? channelTab} social={overview ? null : social} canRemove={live} youtube={!noYouTube} onSelect={(key, next) => choose({ channel: key, job: null, social: next })} /></div>}
      </div>

      {showChannels && statisticsOpen ? (
        <StatisticsView first={social} version={demo ? demoChannels : liveAll.channels} source={demo ? sampleStatisticsSource : undefined} />
      ) : showChannels && calendarOpen ? (
        <CalendarView youtube={!noYouTube} version={demo ? demoChannels : liveAll.channels} jobs={demo ? noJobs : liveAll.jobs} source={demo ? sampleSource : undefined} onOpen={(channel, job) => choose({ channel, job })} />
      ) : (
      <>
      <div className="contents lg:flex lg:min-h-0 lg:flex-col lg:gap-3 lg:overflow-y-auto lg:pb-4 lg:[grid-area:2/1] lg:[scrollbar-width:none]">
      <section className="order-1 mx-3 flex-none rounded-xl border bg-card p-3.5 lg:order-2 lg:mr-0 lg:ml-4" aria-label={s.jobs}>
        {live && <JobPicker jobs={channelTab.jobs} selected={liveJob?.info.id ?? null} onSelect={(id) => choose({ channel: channelTab.key, job: id })} />}
        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
          <strong className="flex-[1_1_100%] text-[15px] leading-snug font-bold wrap-anywhere sm:flex-[1_1_200px] lg:flex-auto lg:truncate">{office.jobTitle ?? s.noJob}</strong>
          {office.jobTitle && !live && <Button onClick={() => start(lastJob)}>{s.restart}</Button>}
          {liveJob && live && (
            <>
              <Button aria-pressed={view === 'versions'} onClick={() => { setSelected(null); setView(view === 'versions' ? 'office' : 'versions'); showPanel(); }}>{s.versions}</Button>
              <CloseJob key={liveJob.info.id} job={liveJob} onClose={() => { choose({ channel: channelTab.key, job: null }); void closeJob(liveJob.info.id).catch(() => {}); }} />
            </>
          )}
        </div>
        <WorkBar office={office} progress={live ? liveJob?.info.progress : undefined} chatClosed={live && liveJob?.info.connected === false} />
        {!simple && <StageStrip office={office} />}
      </section>

      <main className={cn('relative order-2 overflow-hidden lg:order-1 lg:min-h-0 [&_canvas]:touch-pan-y! lg:[&_canvas]:touch-none!', !simple && 'mx-3 h-[clamp(210px,54vw,300px)] rounded-xl border sm:h-[clamp(300px,38vw,380px)] lg:mr-0 lg:ml-4 lg:h-[min(30vw,40dvh)] lg:flex-none', simple && 'lg:flex-1')}>
        {simple
          ? <SimpleOffice office={office} teams={shownTeams} selected={selected} onSelect={openAgent} />
          : (
            <Suspense fallback={<p className="absolute inset-0 grid place-content-center text-muted-foreground">{s.opening}</p>}>
              <OfficeScene office={office} time={time} calm={calm} still={narrow} focus={focus} selected={selected} onFocus={setFocus} onSelect={openAgent} onOpenApproval={openApproval} />
            </Suspense>
          )}
      </main>
      {beside && (
        <Panel className="order-3 ml-4 flex min-h-36 flex-1 flex-col overflow-hidden p-0" aria-label={s.departments}>
          <div className="overflow-y-auto p-4 [scrollbar-width:thin]"><Title className="mb-2">{s.departments}</Title>{teams}</div>
        </Panel>
      )}
      </div>

      <aside className="@container order-3 mx-3 flex scroll-mt-32 flex-col gap-3 max-lg:group-data-[waiting=true]/app:order-0 lg:order-none lg:mx-4 lg:mb-4 lg:overflow-y-auto lg:rounded-xl lg:[grid-area:2/2] lg:[scrollbar-width:thin]" ref={panel} aria-label={s.panel}>
        {view === 'prompts' && !selected ? (
          <PromptPanel key={live ? 'live' : 'sample'} store={promptStore} live={live} onChange={setPrompts} onClose={() => setView('office')} />
        ) : view === 'versions' && live && !selected ? (
          <VersionsPanel key={liveJob?.info.id ?? lobbyId} jobId={liveJob?.info.id ?? null} busy={Object.values(office.agents).some((agent) => agent.status === 'working')} refreshKey={office.log.length} onClose={() => setView('office')} />
        ) : (
        <>
        {!selected && approvalCard}
        {!selected && live && showUpdate && liveAll.news.newVersion && (
          <Panel>
            <Title>{s.newVersion(liveAll.news.newVersion)}</Title>
            <Hint>{s.updateHelp}</Hint>
            <pre className="mt-2.5 overflow-x-auto rounded-md bg-muted px-3 py-2 text-[13px]"><code>npm run update</code></pre>
            <Hint>{s.updateKeeps}</Hint>
            <Actions>
              <a className={buttonVariants()} href={`https://github.com/celikkalper/framecrew/releases/tag/v${liveAll.news.newVersion}`} target="_blank" rel="noreferrer">{s.whatsNew}</a>
              <Button onClick={() => setShowUpdate(false)}>{s.closeNotice}</Button>
            </Actions>
          </Panel>
        )}
        {!selected && live && liveAll.news.notesToCompare.length > 0 && (
          <Panel>
            <Title>{s.notesCompare}</Title>
            <Hint>{s.notesCompareHelp}</Hint>
            <ul className="mt-2 list-disc pl-4.5 text-[13px] wrap-anywhere">{liveAll.news.notesToCompare.slice(0, 5).map((note) => <li key={note}>{note}</li>)}</ul>
          </Panel>
        )}
        {!selected && live && liveAll.news.ruleProblems.length > 0 && (
          <Panel>
            <Title>{s.ruleNotes}</Title>
            <Hint>{s.ruleNotesHelp}</Hint>
            <ul className="mt-2 list-disc pl-4.5 text-[13px] wrap-anywhere">{liveAll.news.ruleProblems.slice(0, 5).map(({ note, problem }) => <li key={note}>{note}: {problem === 'long' ? s.ruleNoteLong : s.ruleNoteUnknown}</li>)}</ul>
          </Panel>
        )}
        {!selected && !office.approval && live && liveJob?.info.unheard && <Panel className="border-2 border-primary" role="status"><Title>{s.decisionKept}</Title><Hint>{s.decisionKeptHelp}</Hint></Panel>}
        {(live || quiet) && !office.jobTitle && !selected && !posts && channelTab.channel && <ChannelSummary channel={channelTab.channel} style={colour} />}
        {posts && !selected && <SocialPanel key={`${channelTab.key} ${posts}`} social={posts} channel={channelTab.channel!} version={demo ? demoChannels : liveAll.channels} source={demo ? sampleSource.load : undefined} style={colour} />}
        {/* Without a job it leaves room for the commands below it. */}
        {beside && !selected && media.length > 0 && <Panel><MediaPanel key={liveJob?.info.id ?? channelTab.key} items={media} few={office.jobTitle ? 6 : 3} /></Panel>}
        {(!office.jobTitle || office.jobFinished) && !selected && !quiet && (live
          ? <LiveWelcome channel={channelTab.channel} side={social} work={liveAll.work ?? (noYouTube ? 'social' : liveAll.channels.length ? 'both' : null)} unchosen={!channelTab.channel && liveAll.channels.length > 0} canChange={liveAll.channels.every((item) => !item.youtube)} finished={office.jobFinished} prompts={prompts} onOpenPrompts={openPrompts} />
          : <NewJob finished={office.jobFinished} prompts={prompts} onStart={start} onOpenPrompts={openPrompts} />)}

        {selected ? (
          <AgentDetail id={selected} state={office.agents[selected]} live={live} officePlatform={liveAll.platform} onClose={() => setSelected(null)} />
        ) : beside ? (
          (office.jobTitle || office.log.length > 0) && <Panel><Title className="mb-3">{s.feed}</Title><Feed office={office} /></Panel>
        ) : (
          <Panel>
            <Tabbed label={s.panel} value={tab} onChange={setTab} options={[['departments', s.departments], ['feed', s.feed], ...(live ? [['media', s.media.title] as const] : [])] as const}>
              <TabsContent value="departments">{teams}</TabsContent>
              <TabsContent value="feed"><Feed office={office} /></TabsContent>
              {live && <TabsContent value="media"><MediaPanel key={liveJob?.info.id ?? channelTab.key} items={media} bare /></TabsContent>}
            </Tabbed>
          </Panel>
        )}
        </>
        )}
      </aside>
      </>
      )}
      {showChannels && (
        <nav aria-label={s.views} className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-3 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
          {([[null, Box, s.office, ''], [calendarTab, CalendarDays, s.calendar.title, 'text-calendar'], [statisticsTab, ChartLine, s.statistics.title, 'text-statistics']] as const).map(([key, Icon, name, colour]) => (
            <button key={name} type="button" aria-current={(key ?? null) === (overview ? choice.channel : null) ? 'page' : undefined} onClick={() => toggleView(key)}
              className="relative grid min-h-15 place-items-center content-center gap-1 text-xs font-medium text-muted-foreground aria-[current]:text-foreground">
              <Icon className={cn('size-5', colour)} aria-hidden="true" />{name}
              {key === null && tabs.some((item) => item.waiting > 0) && <i className="absolute top-2 left-[calc(50%+10px)] size-2.5 rounded-full border-2 border-card bg-primary"><span className="sr-only">{s.waitingForYou}</span></i>}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
