import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { bestVideos, change, countable, daily, earns, lastDay, lastRevenueDay, newestVideos, together, watched, type Metric, type Period, type Statistics, type StatisticsChannel, type VideoRow } from '../domain/statistics';
import { lastInstagramDay } from '../domain/instagramStatistics';
import { lastTikTokDay } from '../domain/tiktokStatistics';
import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import { loadStatistics, refreshStatistics } from '../live/liveConnection';
import type { Channel, Social } from '../live/liveJobs';
import { channelColours } from './channelColours';
import { Empty, Hint, Notice, Segmented, Title } from './kit';
import { InstagramStatistics } from './InstagramStatistics';
import { PlatformLogo } from './PlatformLogo';
import { Sideways } from './Sideways';
import { TikTokStatistics } from './TikTokStatistics';
import { box, dayText, DayChart, number, percent, signed, Trend } from './statisticsParts';

const frame = 'mx-3 mb-3 grid content-start gap-3 lg:mx-0 lg:mb-0 lg:overflow-y-auto lg:px-4 lg:pb-4 lg:[grid-area:2/1/4/3] lg:[scrollbar-width:thin]';
const stale = 3_600_000;
const shownVideos = 10;

const money = (value: number) => new Intl.NumberFormat(locale(), { style: 'currency', currency: 'USD', maximumFractionDigits: Math.abs(value) >= 1000 ? 0 : 2 }).format(value);
const show = (metric: Metric, value: number | null) => (value === null ? '–' : metric === 'minutes' ? t().statistics.hours(number(value / 60)) : metric === 'revenue' ? money(value) : metric === 'subscribers' ? signed(value) : number(value));

function VideoList({ rows, colour, nameOf }: { rows: VideoRow[]; colour: Record<string, CSSProperties>; /** Leave out where all are of one channel. */ nameOf: ((slug: string) => string) | null }) {
  const s = t().statistics;
  return (
    <ol className="mt-2 text-[13px]">
      {rows.slice(0, shownVideos).map(({ channel, video, views, percentage, revenue, standing }) => (
        <li key={video.id} style={colour[channel]} className="grid gap-x-3 border-t py-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline">
          <span className="min-w-0">{/^[\w-]{11}$/.test(video.id) ? <a className="font-semibold wrap-anywhere hover:underline" href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noreferrer">{video.title}</a> : <span className="font-semibold wrap-anywhere">{video.title}</span>}{video.short && <span className="ml-1.5 rounded bg-shorts px-1 text-[10px] font-bold text-white">{t().calendar.tag.shorts}</span>}
            <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">{nameOf && <><i aria-hidden="true" className="size-2 rounded-full bg-channel" />{nameOf(channel)}</>}{video.publishedAt && <span>{dayText(video.publishedAt.slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' })}</span>}<span>{s.reactions(number(video.likes), number(video.comments))}</span></span></span>
          <span className="flex flex-wrap items-baseline gap-x-3 tabular-nums sm:justify-end"><strong className="font-semibold">{t().calendar.views(number(views))}</strong>{percentage !== null && <span>{s.watchedPart(percent(percentage))}</span>}{rows.some((row) => row.revenue !== null) && <span className="empty:max-sm:hidden sm:min-w-16 sm:text-right">{revenue === null ? '' : money(revenue)}</span>}
            <span className={cn('empty:max-sm:hidden sm:min-w-14 sm:text-right', standing === 'new' || standing === null ? 'text-muted-foreground' : standing >= 1.5 ? 'font-semibold text-pass' : standing <= 0.5 ? 'font-semibold text-danger' : 'text-muted-foreground')}>{standing === null ? '' : standing === 'new' ? s.newVideo : s.times(new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(standing))}</span></span>
        </li>
      ))}
    </ol>
  );
}

const old = (numbers: { checkedAt: string } | null) => Date.now() - Date.parse(numbers?.checkedAt ?? '1970-01-01') > stale;
const places = { youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok' } as const;
const officeSource = { load: loadStatistics, refresh: refreshStatistics };

/** How the channels are doing on YouTube, Instagram or TikTok, all together or one of them. All three are only read. */
export function StatisticsView({ version, first = 'youtube', source = officeSource }: { version: Channel[]; /** The side of the channel the user comes from. */ first?: Social; source?: typeof officeSource }) {
  const s = t().statistics;
  const [data, setData] = useState<Statistics | null>(null);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [period, setPeriod] = useState<Period>(28);
  const [wanted, setMetric] = useState<Metric>('views');
  const [chosen, setChosen] = useState<string | null>(null);
  const [wantedSide, setSide] = useState<Social>(first);
  const asked = useRef(false);
  const top = useRef<HTMLDivElement>(null);

  const refresh = useCallback(() => {
    setAsking(true);
    source.refresh().then(({ results, statistics }) => {
      setData(statistics);
      setFailed(false);
      const words = t();
      setProblems(results.filter((item) => item.error).map((item) => {
        const known: Record<string, string> = item.place ? words.statistics[item.place].problems : { otherChannel: words.calendar.otherChannel, notConnected: words.calendar.notConnected };
        return `${statistics.channels.find((channel) => channel.slug === item.channel)?.name ?? item.channel}${item.place ? ` (${places[item.place]})` : ''}: ${known[item.error!] ?? item.error}`;
      }));
    }).catch(() => setFailed(true)).finally(() => setAsking(false));
  }, [source]);
  useEffect(() => {
    let gone = false;
    source.load().then((next) => {
      if (gone) return;
      setData(next);
      setFailed(false);
      // Opened with old numbers: ask once by itself.
      if (asked.current) return;
      asked.current = true;
      if (next.channels.some(({ connected, numbers, instagram, tiktok }) => (connected && old(numbers)) || (instagram?.connected && old(instagram.numbers)) || (tiktok?.connected && old(tiktok.numbers)))) refresh();
    }).catch(() => { if (!gone) setFailed(true); });
    return () => { gone = true; };
  }, [version, source, refresh]);

  if (!data) return <main className={frame}>{failed ? <Notice error role="alert">{s.loadFailed}</Notice> : <Empty>…</Empty>}</main>;
  const colour = channelColours(data.channels);
  const accounts = data.channels.flatMap(({ slug, name, instagram }) => (instagram ? [{ slug, name, ...instagram }] : []));
  const tiktoks = data.channels.flatMap(({ slug, name, tiktok }) => (tiktok ? [{ slug, name, ...tiktok }] : []));
  // A profile that lives elsewhere alone has no place among the YouTube channels.
  const onYouTube = data.channels.filter((channel) => channel.connected || channel.youtube !== false);
  // Only with an account elsewhere is there something to choose.
  const sides: Social[] = [...(onYouTube.length || !(accounts.length + tiktoks.length) ? ['youtube' as const] : []), ...(accounts.length ? ['instagram' as const] : []), ...(tiktoks.length ? ['tiktok' as const] : [])];
  const side = sides.includes(wantedSide) ? wantedSide : sides[0]!;
  const elsewhere = side === 'instagram' ? accounts : side === 'tiktok' ? tiktoks : null;
  const choices: { slug: string; name: string }[] = elsewhere ?? onYouTube;
  const withNumbers = data.channels.filter((channel): channel is StatisticsChannel & { numbers: NonNullable<StatisticsChannel['numbers']> } => channel.numbers !== null);
  const picked = data.channels.find((channel) => channel.slug === chosen && choices.some(({ slug }) => slug === chosen)) ?? null;
  const one = withNumbers.find((channel) => channel.slug === picked?.slug) ?? null;
  const shown = picked ? (one ? [one] : []) : withNumbers;
  const end = lastDay(shown);
  const read = elsewhere ? elsewhere.filter(({ slug }) => !picked || slug === picked.slug).flatMap(({ numbers }) => numbers ?? []) : shown.map((channel) => channel.numbers);
  const lastCheck = read.map((numbers) => numbers.checkedAt).sort().at(-1);
  const upTo = side === 'instagram' ? lastInstagramDay(accounts.filter(({ slug }) => !picked || slug === picked.slug)) : side === 'tiktok' ? lastTikTokDay(tiktoks.filter(({ slug }) => !picked || slug === picked.slug)) : end;
  const paidEnd = lastRevenueDay(shown);
  const endOf = (id: Metric) => (id === 'revenue' ? paidEnd : end);
  const metric = wanted === 'revenue' && !paidEnd ? 'views' : wanted;
  const chartEnd = endOf(metric);
  const metrics: Metric[] = ['views', 'minutes', 'subscribers', 'likes', 'comments', ...(paidEnd ? ['revenue' as const] : [])];
  // The total of subscribers, the metrics and, for one channel, the part watched. With an odd number the first card is twice as wide, so no row ends in a hole.
  const cards = 1 + metrics.length + Number(Boolean(one));
  const counted = (id: Metric) => { const day = endOf(id); return day ? countable(shown, id, day, period).map((channel) => channel.numbers!) : []; };
  const left = end ? shown.filter((channel) => !countable(shown, 'views', end, period).includes(channel)).map((channel) => channel.name) : [];
  const line = chartEnd ? counted(metric).map((numbers) => daily(numbers, metric, chartEnd, period)).reduce<(number | null)[]>((all, next) => next.map((value, index) => (value === null ? all[index] ?? null : (all[index] ?? 0) + value)), []) : [];
  const chartStyle = (one ? colour[one.slug] : { '--channel': 'var(--pass)' }) as CSSProperties;
  const best = bestVideos(shown, period);
  const nameOf = (slug: string) => data.channels.find((channel) => channel.slug === slug)?.name ?? slug;
  const paidAll = lastRevenueDay(withNumbers);
  const part = one && end ? watched(one.numbers, end, period) : null;
  const choose = (slug: string | null) => { setChosen(slug); top.current?.scrollIntoView({ block: 'start' }); };
  const notes = shown.flatMap(({ name, numbers }) => (numbers.analytics === 'ok' ? (earns(numbers) || !numbers.days.length ? [] : [{ name, text: numbers.revenue === 'noPermission' ? s.noRevenuePermission : numbers.revenue === 'notMonetized' ? s.notMonetized : s.revenueLater }]) : [{ name, text: numbers.analytics === 'noPermission' ? s.noPermission : numbers.analytics === 'apiOff' ? s.apiOff : s.analyticsFailed(numbers.analytics) }]));
  const subscribers = shown.map((channel) => channel.numbers.totals.subscribers);

  return (
    <main className={frame}>
      <div ref={top} className="flex flex-wrap items-center gap-2 scroll-mt-20">
        <Title className="flex-[1_1_100%] lg:flex-auto">{picked ? picked.name : s.allChannels}</Title>
        {sides.length > 1 && <Segmented label={s.side} value={side} onChange={setSide} options={sides.map((id) => [id, <span key={id} className="flex items-center gap-1.5"><PlatformLogo id={id} />{places[id]}</span>] as const)} />}
        <Segmented label={s.period} value={String(period)} onChange={(value) => setPeriod(Number(value) as Period)} options={[['7', s.days(7)], ['28', s.days(28)], ['90', s.days(90)]] as const} />
        <Button disabled={asking || !data.channels.some((channel) => channel.connected || channel.instagram?.connected || channel.tiktok?.connected)} title={s.refreshHint} onClick={refresh}><RefreshCw className={cn(asking && 'animate-spin')} aria-hidden="true" />{asking ? s.asking : s.refresh}</Button>
      </div>
      {choices.length > 1 && (
        <div role="group" aria-label={s.pickChannel}><Sideways className="gap-1.5">
          <Button aria-pressed={!picked} onClick={() => setChosen(null)}>{s.allChannels}</Button>
          {choices.map((channel) => (
            <Button key={channel.slug} style={colour[channel.slug]} aria-pressed={picked?.slug === channel.slug} onClick={() => setChosen(channel.slug)}
              className={cn('border-channel-ink', picked?.slug === channel.slug && 'border-transparent bg-channel text-white hover:border-transparent hover:bg-channel hover:opacity-90 aria-pressed:border-transparent aria-pressed:bg-channel')}>
              {picked?.slug !== channel.slug && <i aria-hidden="true" className="size-2 rounded-full bg-channel" />}{channel.name}
            </Button>
          ))}
        </Sideways></div>
      )}
      <div role="status" className="text-[13px] text-muted-foreground empty:hidden">
        {lastCheck && upTo && <p>{s.upTo(dayText(upTo))} {t().calendar.lastCheck(new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(lastCheck)))}</p>}
        {!elsewhere && !picked && left.length > 0 && <p>{s.leftOut(left.join(', '))}</p>}
        {problems.map((text) => <p key={text} className="wrap-anywhere text-danger">{text}</p>)}
        {failed && <p className="text-danger">{s.loadFailed}</p>}
      </div>

      {side === 'tiktok' ? <TikTokStatistics accounts={tiktoks} picked={tiktoks.find(({ slug }) => slug === picked?.slug) ?? null} period={period} asking={asking} colour={colour} onPick={choose} /> : side === 'instagram' ? <InstagramStatistics accounts={accounts} picked={accounts.find(({ slug }) => slug === picked?.slug) ?? null} period={period} asking={asking} colour={colour} onPick={choose} /> : <>
      {!shown.length && <Card className={box}><Empty>{picked ? (picked.connected ? (asking ? s.asking : s.nothingYet) : s.channelNotConnected(picked.name)) : !data.channels.length ? t().calendar.noChannels : data.channels.some((channel) => channel.connected) ? (asking ? s.asking : s.nothingYet) : s.noneConnected}</Empty></Card>}
      {end && chartEnd && (
        <>
          <div className={cn('grid grid-cols-2 gap-3', cards === 6 ? 'lg:grid-cols-3' : 'lg:grid-cols-4')}>
            <Card className={cn(box, cards % 2 && 'col-span-2')}><span className="text-[13px] text-muted-foreground">{s.subscribersTotal}</span><strong className="block text-2xl font-bold tabular-nums">{subscribers.every((value) => value === null) ? '–' : number(subscribers.reduce<number>((all, value) => all + (value ?? 0), 0))}</strong><span className="text-xs text-muted-foreground">{s.videosPublic(shown.reduce((all, channel) => all + channel.numbers.totals.videos, 0))}{one && `, ${s.allTime(number(one.numbers.totals.views))}`}</span></Card>
            {metrics.map((id) => {
              const value = together(counted(id).map((numbers) => change(numbers, id, endOf(id)!, period)));
              return <Card key={id} className={box}><span className="text-[13px] text-muted-foreground">{id === 'subscribers' ? s.subscribersWon : s.metric[id]}</span><strong className="block text-2xl font-bold tabular-nums">{show(id, value.now)}</strong><Trend value={value} long /></Card>;
            })}
            {one && <Card className={box}><span className="text-[13px] text-muted-foreground">{s.watched}</span><strong className="block text-2xl font-bold tabular-nums">{part === null ? '–' : percent(part)}</strong><span className="text-xs text-muted-foreground">{s.watchedHelp}</span></Card>}
          </div>

          <Card className={box}>
            <div className="flex flex-wrap items-center justify-between gap-2"><Title>{s.perDay}</Title><Segmented label={s.perDay} value={metric} onChange={setMetric} options={metrics.map((id) => [id, s.metric[id]] as const)} /></div>
            <DayChart values={line} end={chartEnd} name={s.metric[metric]} show={(value) => show(metric, value)} mark={metric === 'minutes' ? (value) => number(value / 60) : metric === 'revenue' ? money : number} unit={metric === 'minutes' ? 60 : 1} least={metric === 'revenue' ? 0.01 : 1} empty={metric === 'minutes' || metric === 'likes' || metric === 'comments' ? s.needsPermission : s.collecting} style={chartStyle} />
          </Card>
        </>
      )}

      {picked && notes.length > 0 && <Card className={cn(box, 'text-[13px]')}>{notes.map(({ name, text }) => <p key={name} className="first-letter:uppercase wrap-anywhere">{text}</p>)}</Card>}
      {!picked && onYouTube.length > 0 && (
        <Card className={box}>
          <Title>{s.channels}</Title>
          <ul className="mt-2.5 grid gap-2 sm:hidden">
            {onYouTube.map((channel) => {
              const { numbers } = channel;
              const views = numbers && end ? change(numbers, 'views', end, period) : null;
              return (
                <li key={channel.slug} style={colour[channel.slug]}>
                  <button type="button" disabled={!numbers} className="grid min-h-11 w-full gap-1 rounded-lg border-2 border-channel-ink bg-cell px-3 py-2.5 text-left text-[13px] hover:bg-accent" onClick={() => choose(channel.slug)}>
                    <span className="flex items-center gap-2 text-sm font-semibold"><i aria-hidden="true" className="size-2 flex-none rounded-full bg-channel" /><span className="flex-auto wrap-anywhere">{channel.name}</span>{views && <Trend value={views} />}</span>
                    {numbers && end && views
                      ? <span className="flex flex-wrap justify-between gap-x-3 text-muted-foreground tabular-nums"><span>{t().calendar.views(show('views', views.now))}</span><span>{show('minutes', change(numbers, 'minutes', end, period).now)}</span><span>{s.reactions(show('likes', change(numbers, 'likes', end, period).now), show('comments', change(numbers, 'comments', end, period).now))}</span>{paidAll && <span>{show('revenue', change(numbers, 'revenue', paidAll, period).now)}</span>}</span>
                      : <span className="text-muted-foreground">{channel.connected ? s.nothingYet : t().calendar.notConnected}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="relative mt-2 overflow-x-auto max-sm:hidden [scrollbar-width:thin]">
            <table className="w-full min-w-[42rem] text-right text-[13px] tabular-nums">
              <thead><tr className="text-muted-foreground *:px-2 *:py-1.5 *:font-medium"><th className="pl-0! text-left">{s.channel}</th><th>{s.subscribersTotal}</th><th>{s.metric.views}</th><th>{s.metric.minutes}</th><th>{s.watched}</th><th>{s.metric.likes}</th><th>{s.metric.comments}</th>{paidAll && <th>{s.metric.revenue}</th>}<th className="pr-0!">{s.trend}</th></tr></thead>
              <tbody>
                {onYouTube.map((channel) => {
                  const { numbers } = channel;
                  const views = numbers && end ? change(numbers, 'views', end, period) : null;
                  const seen = numbers && end ? watched(numbers, end, period) : null;
                  const name = <span className="flex items-center gap-2 text-left font-semibold"><i aria-hidden="true" className="size-2 flex-none rounded-full bg-channel" /><span className="wrap-anywhere">{channel.name}</span></span>;
                  return (
                    <tr key={channel.slug} style={colour[channel.slug]} className={"border-t *:px-2 *:py-2"}>
                      <th scope="row" className="pl-0! text-left font-normal">{numbers ? <button type="button" className="hover:underline" title={s.onlyThis} onClick={() => choose(channel.slug)}>{name}</button> : name}</th>
                      {numbers && end && views ? (
                        <><td>{numbers.totals.subscribers === null ? '–' : number(numbers.totals.subscribers)}</td><td>{show('views', views.now)}</td><td>{show('minutes', change(numbers, 'minutes', end, period).now)}</td><td>{seen === null ? '–' : percent(seen)}</td><td>{show('likes', change(numbers, 'likes', end, period).now)}</td><td>{show('comments', change(numbers, 'comments', end, period).now)}</td>{paidAll && <td>{show('revenue', change(numbers, 'revenue', paidAll, period).now)}</td>}<td className="pr-0!"><Trend value={views} /></td></>
                      ) : <td colSpan={paidAll ? 8 : 7} className="pr-0! text-left text-muted-foreground">{channel.connected ? s.nothingYet : t().calendar.notConnected}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {notes.length > 0 && <ul className="mt-2 grid gap-1 border-t pt-2.5 text-[13px]">{notes.map(({ name, text }) => <li key={name} className="wrap-anywhere"><strong className="font-semibold">{name}:</strong> {text}</li>)}</ul>}
        </Card>
      )}

      {shown.length > 0 && (
        <div className={cn('grid items-start gap-3', one && 'xl:grid-cols-2')}>
          {best.rows.length > 0 && (
            <Card className={box}>
              <Title>{s.bestVideos}</Title>
              <Hint>{best.inPeriod ? s.bestInPeriod(period) : s.bestEver} {s.standingHelp}</Hint>
              <VideoList rows={best.rows} colour={colour} nameOf={one ? null : nameOf} />
            </Card>
          )}
          {one && one.numbers.videos.length > 0 && (
            <Card className={box}>
              <Title>{s.newestVideos}</Title>
              <Hint>{s.newestHelp}</Hint>
              <VideoList rows={newestVideos(one)} colour={colour} nameOf={null} />
            </Card>
          )}
        </div>
      )}
      </>}
    </main>
  );
}
