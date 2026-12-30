import { useState, type CSSProperties } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { shiftDay, together, type Period } from '../domain/statistics';
import { firstTikTokDay, lastTikTokDay, sortedTikToks, tiktokChange, tiktokDaily, videoOrders, type TikTokAccount, type TikTokMetric, type TikTokNumbers, type VideoOrder } from '../domain/tiktokStatistics';
import { t } from '../i18n/strings';
import { Empty, Hint, Segmented, Title } from './kit';
import { box, dayText, DayChart, number, Rows, signed, Trend } from './statisticsParts';

const metrics: TikTokMetric[] = ['views', 'followers', 'likes', 'comments', 'shares'];
const show = (metric: TikTokMetric, value: number | null) => (value === null ? '–' : metric === 'followers' ? signed(value) : number(value));
const total = (values: (number | null)[]) => (values.every((value) => value === null) ? '–' : number(values.reduce<number>((all, value) => all + (value ?? 0), 0)));
type Known = TikTokAccount & { numbers: TikTokNumbers };

interface Props { accounts: TikTokAccount[]; /** Only this one, else all together. */ picked: TikTokAccount | null; period: Period; asking: boolean; colour: Record<string, CSSProperties>; onPick: (slug: string) => void }

/** How the TikTok accounts are doing. TikTok is only read; it tells totals, and the office works out the days from them. */
export function TikTokStatistics({ accounts, picked, period, asking, colour, onPick }: Props) {
  const s = t().statistics;
  const i = s.instagram;
  const k = s.tiktok;
  const [metric, setMetric] = useState<TikTokMetric>('views');
  const [order, setOrder] = useState<VideoOrder>('views');
  const known = accounts.filter((account): account is Known => account.numbers !== null);
  const shown = picked ? known.filter(({ slug }) => slug === picked.slug) : known;
  const end = lastTikTokDay(shown);
  if (!shown.length || !end) {
    const any = picked ? picked.connected : accounts.some(({ connected }) => connected);
    return <Card className={box}><Empty>{any ? (asking ? s.asking : s.nothingYet) : picked ? k.notConnected(picked.name) : k.noneConnected}</Empty></Card>;
  }
  const valueOf = (id: TikTokMetric) => together(shown.map(({ numbers }) => tiktokChange(numbers, id, end, period)));
  const line = shown.map(({ numbers }) => tiktokDaily(numbers, metric, end, period)).reduce<(number | null)[]>((all, next) => next.map((value, index) => (value === null ? all[index] ?? null : (all[index] ?? 0) + value)), []);
  const first = shown.flatMap(({ numbers }) => firstTikTokDay(numbers) ?? []).sort()[0];
  const short = first !== undefined && first > shiftDay(end, 1 - period);
  const nameOf = picked ? null : (slug: string) => accounts.find((account) => account.slug === slug)?.name ?? slug;
  const videos = sortedTikToks(shown, order);
  const closed = shown.filter(({ numbers }) => numbers.state === 'noPermission');
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Card className={box}><span className="text-[13px] text-muted-foreground">{i.followersTotal}</span><strong className="block text-2xl font-bold tabular-nums">{total(shown.map(({ numbers }) => numbers.totals.followers))}</strong><span className="text-xs text-muted-foreground">{k.totals(total(shown.map(({ numbers }) => numbers.totals.videos)), total(shown.map(({ numbers }) => numbers.totals.likes)))}</span></Card>
        {metrics.map((id) => {
          const value = valueOf(id);
          return <Card key={id} className={box}><span className="text-[13px] text-muted-foreground">{k.metric[id]}</span><strong className="block text-2xl font-bold tabular-nums">{show(id, value.now)}</strong>{value.now === null ? <span className="text-xs text-muted-foreground">{k.later}</span> : short ? <span className="text-xs text-muted-foreground">{k.since(dayText(first))}</span> : <Trend value={value} long />}</Card>;
        })}
      </div>

      <Card className={box}>
        <div className="flex flex-wrap items-center justify-between gap-2"><Title>{s.perDay}</Title><Segmented label={s.perDay} value={metric} onChange={setMetric} options={metrics.map((id) => [id, k.metric[id]] as const)} /></div>
        <DayChart values={line} end={end} name={k.metric[metric]} show={(value) => show(metric, value)} empty={k.later} style={(picked ? colour[picked.slug] : { '--channel': '#0f8f8a' }) as CSSProperties} />
        <Hint>{k.daysHelp}</Hint>
      </Card>

      {closed.length > 0 && <Card className={cn(box, 'text-[13px]')}>{closed.map(({ slug, name }) => <p key={slug} className="wrap-anywhere"><strong className="font-semibold">{name}:</strong> {k.noPermission}</p>)}</Card>}

      {!picked && accounts.length > 1 && (
        <Card className={box}>
          <Title>{i.accounts}</Title>
          <div className="relative mt-2 overflow-x-auto [scrollbar-width:thin]">
            <table className="w-full min-w-[36rem] text-right text-[13px] tabular-nums">
              <thead><tr className="text-muted-foreground *:px-2 *:py-1.5 *:font-medium"><th className="pl-0! text-left">{i.account}</th><th>{i.followersTotal}</th>{metrics.map((id) => <th key={id}>{k.metric[id]}</th>)}<th className="pr-0!">{s.trend}</th></tr></thead>
              <tbody>
                {accounts.map(({ slug, name, username, connected, numbers }) => {
                  const label = <span className="flex items-center gap-2 text-left font-semibold"><i aria-hidden="true" className="size-2 flex-none rounded-full bg-channel" /><span className="wrap-anywhere">{name}{username && <span className="block text-xs font-normal text-muted-foreground">@{username}</span>}</span></span>;
                  return (
                    <tr key={slug} style={colour[slug]} className="border-t *:px-2 *:py-2">
                      <th scope="row" className="pl-0! text-left font-normal">{numbers ? <button type="button" className="hover:underline" title={s.onlyThis} onClick={() => onPick(slug)}>{label}</button> : label}</th>
                      {numbers
                        ? <><td>{total([numbers.totals.followers])}</td>{metrics.map((id) => <td key={id}>{show(id, tiktokChange(numbers, id, end, period).now)}</td>)}<td className="pr-0!"><Trend value={tiktokChange(numbers, 'views', end, period)} /></td></>
                        : <td colSpan={7} className="pr-0! text-left text-muted-foreground">{connected ? s.nothingYet : i.off}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card className={box}>
        <div className="flex flex-wrap items-center justify-between gap-2"><Title>{k.videos}</Title>{videos.length > 1 && <Segmented label={i.order} value={order} onChange={setOrder} options={videoOrders.map((id) => [id, k.orders[id]] as const)} />}</div>
        <Hint>{k.videosHelp}</Hint>
        {videos.length ? <Rows rows={videos} colour={colour} nameOf={nameOf} site="https://www.tiktok.com/" noTitle={i.noCaption} facts={(video) => (
          <><strong className="font-semibold">{t().calendar.views(number(video.views))}</strong>
            <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground sm:justify-end"><span>{i.likes(number(video.likes))}</span><span>{i.comments(number(video.comments))}</span><span>{i.shares(number(video.shares))}</span></span></>
        )} /> : <Empty>{k.noVideos}</Empty>}
      </Card>
    </>
  );
}
