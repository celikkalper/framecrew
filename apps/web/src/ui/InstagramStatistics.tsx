import { useState, type CSSProperties, type ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { instagramChange, instagramDaily, lastInstagramDay, newestStories, postOrders, sortedPosts, type InstagramAccount, type InstagramMetric, type InstagramNumbers, type PostOrder } from '../domain/instagramStatistics';
import { together, type Period } from '../domain/statistics';
import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import { Empty, Hint, Segmented, Title } from './kit';
import { box, dayText, DayChart, number, signed, Trend } from './statisticsParts';

const metrics: InstagramMetric[] = ['views', 'reach', 'interactions', 'visits', 'followers'];
const show = (metric: InstagramMetric, value: number | null) => (value === null ? '–' : metric === 'followers' ? signed(value) : number(value));
const shownRows = 10;
type Known = InstagramAccount & { numbers: InstagramNumbers };

interface Item { id: string; channel: string; title: string; url: string | null; publishedAt: string | null }
function Rows<Row extends Item>({ rows, colour, nameOf, tag, facts }: { rows: Row[]; colour: Record<string, CSSProperties>; nameOf: ((slug: string) => string) | null; tag?: (row: Row) => string; facts: (row: Row) => ReactNode }) {
  const s = t().statistics.instagram;
  return (
    <ol className="mt-2 text-[13px]">
      {rows.slice(0, shownRows).map((row) => (
        <li key={`${row.channel}/${row.id}`} style={colour[row.channel]} className="grid gap-x-3 gap-y-0.5 border-t py-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline">
          <span className="min-w-0">
            {row.url?.startsWith('https://www.instagram.com/') ? <a className="font-semibold wrap-anywhere hover:underline" href={row.url} target="_blank" rel="noreferrer">{row.title || s.noCaption}</a> : <span className="font-semibold wrap-anywhere">{row.title || s.noCaption}</span>}
            <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">{nameOf && <><i aria-hidden="true" className="size-2 rounded-full bg-channel" />{nameOf(row.channel)}</>}{tag && <span className="font-semibold">{tag(row)}</span>}{row.publishedAt && <span>{dayText(row.publishedAt.slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' })}</span>}</span>
          </span>
          <span className="tabular-nums sm:text-right">{facts(row)}</span>
        </li>
      ))}
    </ol>
  );
}

interface Props { accounts: InstagramAccount[]; /** Only this one, else all together. */ picked: InstagramAccount | null; period: Period; asking: boolean; colour: Record<string, CSSProperties>; onPick: (slug: string) => void }

/** How the Instagram accounts are doing. Meta is only read. */
export function InstagramStatistics({ accounts, picked, period, asking, colour, onPick }: Props) {
  const s = t().statistics;
  const i = s.instagram;
  const [metric, setMetric] = useState<InstagramMetric>('views');
  const [order, setOrder] = useState<PostOrder>('views');
  const known = accounts.filter((account): account is Known => account.numbers !== null);
  const shown = picked ? known.filter(({ slug }) => slug === picked.slug) : known;
  const end = lastInstagramDay(shown);
  if (!shown.length || !end) {
    const any = picked ? picked.connected : accounts.some(({ connected }) => connected);
    return <Card className={box}><Empty>{any ? (asking ? s.asking : s.nothingYet) : picked ? i.notConnected(picked.name) : i.noneConnected}</Empty></Card>;
  }
  const measured = shown.filter(({ numbers }) => numbers.days.length > 0);
  // Reached people cannot be added up over accounts either, but the sum is what is asked for; the note says how it counts.
  const valueOf = (id: InstagramMetric) => together(shown.map(({ numbers }) => instagramChange(numbers, id, end, period)));
  const lineOf = (id: InstagramMetric) => shown.map(({ numbers }) => instagramDaily(numbers, id, end, period)).reduce<(number | null)[]>((all, next) => next.map((value, index) => (value === null ? all[index] ?? null : (all[index] ?? 0) + value)), []);
  const line = lineOf(metric);
  const followers = shown.map(({ numbers }) => numbers.totals.followers);
  const nameOf = picked ? null : (slug: string) => accounts.find((account) => account.slug === slug)?.name ?? slug;
  const posts = sortedPosts(shown, order);
  const stories = newestStories(shown);
  const closed = shown.filter(({ numbers }) => numbers.state === 'noPermission');
  const decimal = (value: number) => new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(value);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Card className={box}><span className="text-[13px] text-muted-foreground">{i.followersTotal}</span><strong className="block text-2xl font-bold tabular-nums">{followers.every((value) => value === null) ? '–' : number(followers.reduce<number>((all, value) => all + (value ?? 0), 0))}</strong><span className="text-xs text-muted-foreground">{i.posts(shown.reduce((all, { numbers }) => all + numbers.totals.posts, 0))}</span></Card>
        {metrics.map((id) => {
          const value = valueOf(id);
          const days = lineOf(id).filter((day) => day !== null).length;
          return <Card key={id} className={box}><span className="text-[13px] text-muted-foreground">{i.metric[id]}</span><strong className="block text-2xl font-bold tabular-nums">{show(id, value.now)}</strong>{id === 'reach' && period === 90 ? <span className="text-xs text-muted-foreground">{i.reachLimit}</span> : id === 'followers' && value.now === null ? <span className="text-xs text-muted-foreground">{i.followersLater}</span> : id !== 'reach' && value.now !== null && days < period ? <span className="text-xs text-muted-foreground">{i.onlyDays(days)}</span> : <Trend value={value} long />}</Card>;
        })}
      </div>

      <Card className={box}>
        <div className="flex flex-wrap items-center justify-between gap-2"><Title>{s.perDay}</Title><Segmented label={s.perDay} value={metric} onChange={setMetric} options={metrics.map((id) => [id, i.metric[id]] as const)} /></div>
        <DayChart values={line} end={end} name={i.metric[metric]} show={(value) => show(metric, value)} empty={metric === 'followers' ? i.followersLater : i.noDays} style={(picked ? colour[picked.slug] : { '--channel': '#9a35c4' }) as CSSProperties} />
        <Hint>{measured.length > 0 && i.reachHelp} {i.late}</Hint>
      </Card>

      {closed.length > 0 && <Card className={cn(box, 'text-[13px]')}>{closed.map(({ slug, name }) => <p key={slug} className="wrap-anywhere"><strong className="font-semibold">{name}:</strong> {i.noPermission}</p>)}</Card>}

      {!picked && accounts.length > 1 && (
        <Card className={box}>
          <Title>{i.accounts}</Title>
          <div className="relative mt-2 overflow-x-auto [scrollbar-width:thin]">
            <table className="w-full min-w-[36rem] text-right text-[13px] tabular-nums">
              <thead><tr className="text-muted-foreground *:px-2 *:py-1.5 *:font-medium"><th className="pl-0! text-left">{i.account}</th><th>{i.followersTotal}</th>{metrics.slice(0, 4).map((id) => <th key={id}>{i.metric[id]}</th>)}<th className="pr-0!">{i.trend}</th></tr></thead>
              <tbody>
                {accounts.map(({ slug, name, username, connected, numbers }) => {
                  const label = <span className="flex items-center gap-2 text-left font-semibold"><i aria-hidden="true" className="size-2 flex-none rounded-full bg-channel" /><span className="wrap-anywhere">{name}{username && <span className="block text-xs font-normal text-muted-foreground">@{username}</span>}</span></span>;
                  return (
                    <tr key={slug} style={colour[slug]} className="border-t *:px-2 *:py-2">
                      <th scope="row" className="pl-0! text-left font-normal">{numbers ? <button type="button" className="hover:underline" title={s.onlyThis} onClick={() => onPick(slug)}>{label}</button> : label}</th>
                      {numbers
                        ? <><td>{numbers.totals.followers === null ? '–' : number(numbers.totals.followers)}</td>{metrics.slice(0, 4).map((id) => <td key={id}>{show(id, instagramChange(numbers, id, end, period).now)}</td>)}<td className="pr-0!"><Trend value={instagramChange(numbers, 'views', end, period)} /></td></>
                        : <td colSpan={6} className="pr-0! text-left text-muted-foreground">{connected ? s.nothingYet : i.off}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <div className={cn('grid items-start gap-3', stories.length > 0 && 'xl:grid-cols-2')}>
        <Card className={box}>
          <div className="flex flex-wrap items-center justify-between gap-2"><Title>{i.postsTitle}</Title>{posts.length > 1 && <Segmented label={i.order} value={order} onChange={setOrder} options={postOrders.map((id) => [id, i.orders[id]] as const)} />}</div>
          <Hint>{i.postsHelp}</Hint>
          {posts.length ? <Rows rows={posts} colour={colour} nameOf={nameOf} tag={({ kind }) => i.kind[kind]} facts={(post) => (
            <><span className="flex flex-wrap gap-x-3 sm:justify-end">{post.views !== undefined && <strong className="font-semibold">{i.views(number(post.views))}</strong>}{post.reach !== undefined && <span>{i.people(number(post.reach))}</span>}{post.seconds !== undefined && <span>{i.seconds(decimal(post.seconds))}</span>}</span>
              <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground sm:justify-end">{post.likes !== null && <span>{i.likes(number(post.likes))}</span>}<span>{i.comments(number(post.comments))}</span>{post.saved !== undefined && <span>{i.saved(number(post.saved))}</span>}{post.shares !== undefined && <span>{i.shares(number(post.shares))}</span>}</span></>
          )} /> : <Empty>{i.noPosts}</Empty>}
        </Card>
        {stories.length > 0 && (
          <Card className={box}>
            <Title>{i.stories}</Title>
            <Hint>{i.storiesHelp}</Hint>
            <Rows rows={stories} colour={colour} nameOf={nameOf} facts={(story) => (story.views === undefined ? <span className="text-muted-foreground">{i.few}</span> : (
              <span className="flex flex-wrap gap-x-3 sm:justify-end"><strong className="font-semibold">{i.views(number(story.views))}</strong>{story.reach !== undefined && <span>{i.people(number(story.reach))}</span>}{story.replies !== undefined && <span>{i.replies(number(story.replies))}</span>}{story.shares !== undefined && <span>{i.shares(number(story.shares))}</span>}</span>
            ))} />
          </Card>
        )}
      </div>
    </>
  );
}
