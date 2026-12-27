import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowDown, ArrowUp, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { bestVideos, change, countable, daily, earns, lastDay, lastRevenueDay, newestVideos, percentChange, shiftDay, together, watched, type Change, type Metric, type Period, type Statistics, type StatisticsChannel, type VideoRow } from '../domain/statistics';
import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import { loadStatistics, refreshStatistics } from '../live/liveConnection';
import type { Channel } from '../live/liveJobs';
import { channelColours } from './channelColours';
import { Empty, Hint, Notice, Segmented, Title } from './kit';
import { Sideways } from './Sideways';

const box = 'block gap-0 p-4 shadow-none';
const frame = 'mx-3 mb-3 grid content-start gap-3 lg:mx-0 lg:mb-0 lg:overflow-y-auto lg:px-4 lg:pb-4 lg:[grid-area:2/1/4/3] lg:[scrollbar-width:thin]';
const stale = 3_600_000;
const shownVideos = 10;

const number = (value: number) => new Intl.NumberFormat(locale(), value >= 100_000 ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: 0 }).format(value);
const money = (value: number) => new Intl.NumberFormat(locale(), { style: 'currency', currency: 'USD', maximumFractionDigits: Math.abs(value) >= 1000 ? 0 : 2 }).format(value);
const signed = (value: number) => `${value > 0 ? '+' : ''}${number(value)}`;
const percent = (value: number) => new Intl.NumberFormat(locale(), { style: 'percent' }).format(value / 100);
const dayText = (date: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }) => new Intl.DateTimeFormat(locale(), { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
const show = (metric: Metric, value: number | null) => (value === null ? '–' : metric === 'minutes' ? t().statistics.hours(number(value / 60)) : metric === 'revenue' ? money(value) : metric === 'subscribers' ? signed(value) : number(value));

/** Up or down against the period before, with a sign and not by colour alone. */
function Trend({ value, long = false }: { value: Change; long?: boolean }) {
  const s = t().statistics;
  const by = percentChange(value);
  if (by === null) return long ? <span className="text-xs text-muted-foreground">{s.noComparison}</span> : <span className="text-muted-foreground">–</span>;
  const Arrow = by < 0 ? ArrowDown : ArrowUp;
  return (
    <span className={cn('inline-flex items-center gap-0.5 whitespace-nowrap', long && 'flex-wrap text-xs', by > 0 ? 'text-pass' : by < 0 ? 'text-danger' : 'text-muted-foreground')}>
      {by !== 0 && <Arrow className="size-3" aria-hidden="true" />}<span className="sr-only">{by < 0 ? '−' : '+'}</span>{percent(Math.abs(by))}{long && <span className="text-muted-foreground lg:ml-1">{s.before}</span>}
    </span>
  );
}

/** A round number a little above the highest value. */
function ceiling(value: number, least = 1) {
  const size = 10 ** Math.floor(Math.log10(Math.max(least, value)));
  return [1, 2, 4, 5, 10].map((step) => step * size).find((step) => step >= value) ?? value;
}

function DayChart({ values, end, metric, style }: { values: (number | null)[]; end: string; metric: Metric; style?: CSSProperties }) {
  const s = t().statistics;
  const [at, setAt] = useState<number | null>(null);
  const known = values.flatMap((value, index) => (value === null ? [] : [{ value, index }]));
  if (known.length < 2) return <Empty>{metric === 'minutes' || metric === 'likes' || metric === 'comments' ? s.needsPermission : s.collecting}</Empty>;
  // Hours are what is read; the axis must be round in hours too.
  const unit = metric === 'minutes' ? 60 : 1;
  const top = ceiling(Math.max(...known.map((point) => point.value)) / unit, metric === 'revenue' ? 0.01 : 1) * unit;
  const lowest = Math.min(...known.map((point) => point.value));
  const floor = lowest < 0 ? -ceiling(-lowest / unit) * unit : 0;
  const x = (index: number) => (index / Math.max(1, values.length - 1)) * 100;
  const y = (value: number) => 100 - ((value - floor) / (top - floor)) * 100;
  const line = known.map((point, index) => `${index ? 'L' : 'M'}${x(point.index)} ${y(point.value)}`).join('');
  const date = (index: number) => shiftDay(end, index - values.length + 1);
  const point = at === null ? null : known.reduce((best, item) => (Math.abs(item.index - at) < Math.abs(best.index - at) ? item : best));
  const total = known.reduce((sum, item) => sum + item.value, 0);
  const marks = floor < 0 ? [top, 0, floor] : [top, top / 2, 0];
  return (
    <div style={style} className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-xs text-muted-foreground tabular-nums">
      <div className="relative h-44 min-w-10" aria-hidden="true">{marks.map((value) => <span key={value} className="absolute right-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${y(value)}%` }}>{metric === 'minutes' ? number(value / 60) : metric === 'revenue' ? money(value) : number(value)}</span>)}</div>
      <div className="relative h-44" onPointerMove={(event) => { const area = event.currentTarget.getBoundingClientRect(); setAt(((event.clientX - area.left) / area.width) * (values.length - 1)); }} onPointerLeave={() => setAt(null)}>
        <svg className="absolute inset-0 size-full overflow-visible text-channel-ink" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={s.chartLabel(s.metric[metric], dayText(date(0)), dayText(end), show(metric, total))}>
          {marks.map((value) => <line key={value} x1="0" x2="100" y1={y(value)} y2={y(value)} className="stroke-border" vectorEffect="non-scaling-stroke" />)}
          <path d={`${line}L${x(known.at(-1)!.index)} ${y(0)}L${x(known[0]!.index)} ${y(0)}Z`} fill="currentColor" opacity=".12" />
          <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {point && (
          <>
            <i className="pointer-events-none absolute size-2.5 -translate-1/2 rounded-full border-2 border-cell bg-channel" style={{ left: `${x(point.index)}%`, top: `${y(point.value)}%` }} />
            <span className="pointer-events-none absolute top-0 z-10 rounded-md bg-foreground px-2 py-1 whitespace-nowrap text-background" style={x(point.index) > 50 ? { right: `${102 - x(point.index)}%` } : { left: `${x(point.index) + 2}%` }}>{dayText(date(point.index))}: <strong className="font-semibold">{show(metric, point.value)}</strong></span>
          </>
        )}
      </div>
      <div className="col-start-2 mt-1.5 flex justify-between" aria-hidden="true"><span>{dayText(date(0), { day: 'numeric', month: 'short' })}</span><span>{dayText(end, { day: 'numeric', month: 'short' })}</span></div>
    </div>
  );
}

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

const officeSource = { load: loadStatistics, refresh: refreshStatistics };

/** How the channels are doing, all together or one of them. YouTube is only read. */
export function StatisticsView({ version, source = officeSource }: { version: Channel[]; source?: typeof officeSource }) {
  const s = t().statistics;
  const [data, setData] = useState<Statistics | null>(null);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [period, setPeriod] = useState<Period>(28);
  const [wanted, setMetric] = useState<Metric>('views');
  const [chosen, setChosen] = useState<string | null>(null);
  const asked = useRef(false);
  const top = useRef<HTMLDivElement>(null);

  const refresh = useCallback(() => {
    setAsking(true);
    source.refresh().then(({ results, statistics }) => {
      setData(statistics);
      setFailed(false);
      const words = t();
      setProblems(results.filter((item) => item.error).map((item) => `${statistics.channels.find((channel) => channel.slug === item.channel)?.name ?? item.channel}: ${item.error === 'otherChannel' ? words.calendar.otherChannel : item.error === 'notConnected' ? words.calendar.notConnected : item.error}`));
    }).catch(() => setFailed(true)).finally(() => setAsking(false));
  }, [source]);
  useEffect(() => {
    let gone = false;
    source.load().then((next) => {
      if (gone) return;
      setData(next);
      setFailed(false);
      // Opened with old numbers: ask YouTube once by itself.
      if (asked.current) return;
      asked.current = true;
      if (next.channels.some((channel) => channel.connected && Date.now() - Date.parse(channel.numbers?.checkedAt ?? '1970-01-01') > stale)) refresh();
    }).catch(() => { if (!gone) setFailed(true); });
    return () => { gone = true; };
  }, [version, source, refresh]);

  if (!data) return <main className={frame}>{failed ? <Notice error role="alert">{s.loadFailed}</Notice> : <Empty>…</Empty>}</main>;
  const colour = channelColours(data.channels);
  const withNumbers = data.channels.filter((channel): channel is StatisticsChannel & { numbers: NonNullable<StatisticsChannel['numbers']> } => channel.numbers !== null);
  const picked = data.channels.find((channel) => channel.slug === chosen) ?? null;
  const one = withNumbers.find((channel) => channel.slug === picked?.slug) ?? null;
  const shown = picked ? (one ? [one] : []) : withNumbers;
  const end = lastDay(shown);
  const lastCheck = shown.map((channel) => channel.numbers.checkedAt).sort().at(-1);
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
        <Segmented label={s.period} value={String(period)} onChange={(value) => setPeriod(Number(value) as Period)} options={[['7', s.days(7)], ['28', s.days(28)], ['90', s.days(90)]] as const} />
        <Button disabled={asking || !data.channels.some((channel) => channel.connected)} title={s.refreshHint} onClick={refresh}><RefreshCw className={cn(asking && 'animate-spin')} aria-hidden="true" />{asking ? t().calendar.refreshing : s.refresh}</Button>
      </div>
      {data.channels.length > 1 && (
        <div role="group" aria-label={s.pickChannel}><Sideways className="gap-1.5 lg:flex-wrap">
          <Button aria-pressed={!picked} onClick={() => setChosen(null)}>{s.allChannels}</Button>
          {data.channels.map((channel) => (
            <Button key={channel.slug} style={colour[channel.slug]} aria-pressed={picked?.slug === channel.slug} onClick={() => setChosen(channel.slug)}
              className={cn('border-channel-ink', picked?.slug === channel.slug && 'border-transparent bg-channel text-white hover:border-transparent hover:bg-channel hover:opacity-90 aria-pressed:border-transparent aria-pressed:bg-channel')}>
              {picked?.slug !== channel.slug && <i aria-hidden="true" className="size-2 rounded-full bg-channel" />}{channel.name}
            </Button>
          ))}
        </Sideways></div>
      )}
      <div role="status" className="text-[13px] text-muted-foreground empty:hidden">
        {lastCheck && end && <p>{s.upTo(dayText(end))} {t().calendar.lastCheck(new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(lastCheck)))}</p>}
        {!picked && left.length > 0 && <p>{s.leftOut(left.join(', '))}</p>}
        {problems.map((text) => <p key={text} className="wrap-anywhere text-danger">{text}</p>)}
        {failed && <p className="text-danger">{s.loadFailed}</p>}
      </div>

      {!shown.length && <Card className={box}><Empty>{picked ? (picked.connected ? (asking ? t().calendar.refreshing : s.nothingYet) : s.channelNotConnected(picked.name)) : !data.channels.length ? t().calendar.noChannels : data.channels.some((channel) => channel.connected) ? (asking ? t().calendar.refreshing : s.nothingYet) : s.noneConnected}</Empty></Card>}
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
            <DayChart values={line} end={chartEnd} metric={metric} style={chartStyle} />
          </Card>
        </>
      )}

      {picked && notes.length > 0 && <Card className={cn(box, 'text-[13px]')}>{notes.map(({ name, text }) => <p key={name} className="first-letter:uppercase wrap-anywhere">{text}</p>)}</Card>}
      {!picked && data.channels.length > 0 && (
        <Card className={box}>
          <Title>{s.channels}</Title>
          <ul className="mt-2.5 grid gap-2 sm:hidden">
            {data.channels.map((channel) => {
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
                {data.channels.map((channel) => {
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
    </main>
  );
}
