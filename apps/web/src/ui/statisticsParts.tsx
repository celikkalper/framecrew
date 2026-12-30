import { useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { percentChange, shiftDay, type Change } from '../domain/statistics';
import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import { Empty } from './kit';

export const box = 'block gap-0 p-4 shadow-none';
export const number = (value: number) => new Intl.NumberFormat(locale(), value >= 100_000 ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: 0 }).format(value);
export const signed = (value: number) => `${value > 0 ? '+' : ''}${number(value)}`;
export const dayText = (date: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }) => new Intl.DateTimeFormat(locale(), { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
export const percent = (value: number) => new Intl.NumberFormat(locale(), { style: 'percent' }).format(value / 100);

/** Up or down against the period before, with a sign and not by colour alone. */
export function Trend({ value, long = false }: { value: Change; long?: boolean }) {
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

interface ChartProps { values: (number | null)[]; end: string; /** What is counted. */ name: string; show: (value: number) => string; /** For the axis, where it is not as `show`. */ mark?: (value: number) => string; /** The axis is round in these: hours of minutes, say. */ unit?: number; least?: number; /** Said while there are too few days for a line. */ empty: string; style?: CSSProperties }

export function DayChart({ values, end, name, show, mark = number, unit = 1, least = 1, empty, style }: ChartProps) {
  const s = t().statistics;
  const [at, setAt] = useState<number | null>(null);
  const known = values.flatMap((value, index) => (value === null ? [] : [{ value, index }]));
  if (known.length < 2) return <Empty>{empty}</Empty>;
  const top = ceiling(Math.max(...known.map((point) => point.value)) / unit, least) * unit;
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
      <div className="relative h-44 min-w-10" aria-hidden="true">{marks.map((value) => <span key={value} className="absolute right-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${y(value)}%` }}>{mark(value)}</span>)}</div>
      <div className="relative h-44" onPointerMove={(event) => { const area = event.currentTarget.getBoundingClientRect(); setAt(((event.clientX - area.left) / area.width) * (values.length - 1)); }} onPointerLeave={() => setAt(null)}>
        <svg className="absolute inset-0 size-full overflow-visible text-channel-ink" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={s.chartLabel(name, dayText(date(0)), dayText(end), show(total))}>
          {marks.map((value) => <line key={value} x1="0" x2="100" y1={y(value)} y2={y(value)} className="stroke-border" vectorEffect="non-scaling-stroke" />)}
          <path d={`${line}L${x(known.at(-1)!.index)} ${y(0)}L${x(known[0]!.index)} ${y(0)}Z`} fill="currentColor" opacity=".12" />
          <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {point && (
          <>
            <i className="pointer-events-none absolute size-2.5 -translate-1/2 rounded-full border-2 border-cell bg-channel" style={{ left: `${x(point.index)}%`, top: `${y(point.value)}%` }} />
            <span className="pointer-events-none absolute top-0 z-10 rounded-md bg-foreground px-2 py-1 whitespace-nowrap text-background" style={x(point.index) > 50 ? { right: `${102 - x(point.index)}%` } : { left: `${x(point.index) + 2}%` }}>{dayText(date(point.index))}: <strong className="font-semibold">{show(point.value)}</strong></span>
          </>
        )}
      </div>
      <div className="col-start-2 mt-1.5 flex justify-between" aria-hidden="true"><span>{dayText(date(0), { day: 'numeric', month: 'short' })}</span><span>{dayText(end, { day: 'numeric', month: 'short' })}</span></div>
    </div>
  );
}

const shownRows = 10;
interface Item { id: string; channel: string; title: string; url: string | null; publishedAt: string | null }
/** Posts or videos, one below the other. */
export function Rows<Row extends Item>({ rows, colour, nameOf, site, noTitle, tag, facts }: { rows: Row[]; colour: Record<string, CSSProperties>; nameOf: ((slug: string) => string) | null; /** Only links to this address are opened. */ site: string; noTitle: string; tag?: (row: Row) => string; facts: (row: Row) => ReactNode }) {
  return (
    <ol className="mt-2 text-[13px]">
      {rows.slice(0, shownRows).map((row) => (
        <li key={`${row.channel}/${row.id}`} style={colour[row.channel]} className="grid gap-x-3 gap-y-0.5 border-t py-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline">
          <span className="min-w-0">
            {row.url?.startsWith(site) ? <a className="font-semibold wrap-anywhere hover:underline" href={row.url} target="_blank" rel="noreferrer">{row.title || noTitle}</a> : <span className="font-semibold wrap-anywhere">{row.title || noTitle}</span>}
            <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">{nameOf && <><i aria-hidden="true" className="size-2 rounded-full bg-channel" />{nameOf(row.channel)}</>}{tag && <span className="font-semibold">{tag(row)}</span>}{row.publishedAt && <span>{dayText(row.publishedAt.slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' })}</span>}</span>
          </span>
          <span className="tabular-nums sm:text-right">{facts(row)}</span>
        </li>
      ))}
    </ol>
  );
}
