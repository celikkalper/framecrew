import { useEffect, useState, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { mediaPart, type MediaItem, type MediaKind } from '../domain/media';
import { locale } from '../i18n/lang';
import { t } from '../i18n/strings';
import { loadMedia, mediaUrl } from '../live/liveConnection';
import { Empty, Segmented, Title } from './kit';
import { clock, lengthText } from './text';
import { glimpseOf, type Glimpse } from './videoFrame';

/** The time belongs to the address: a picture that was made again is not taken from the browser's memory. */
const source = ({ file, at }: MediaItem) => `${mediaUrl(file)}?at=${at}`;
const nameOf = (file: string) => (file.split('/').pop() ?? file).replace(/\.[^.]+$/, '');

/** What was made for the job, or for the channel while no job runs. Asked again while the office is looked at. */
export function useMedia(live: boolean, jobId: string | null, channel: string | null, working: boolean): MediaItem[] {
  const place = live && (jobId || channel) ? `${jobId ?? ''}|${channel ?? ''}` : null;
  const [found, setFound] = useState<{ place: string; items: MediaItem[] } | null>(null);
  useEffect(() => {
    if (!place) return;
    let left = false;
    let next: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      if (!document.hidden) {
        const items = await loadMedia(jobId, channel).catch(() => null);
        if (left) return;
        // The same list again must not draw everything anew.
        if (items) setFound((before) => (before?.place === place && JSON.stringify(before.items) === JSON.stringify(items) ? before : { place, items }));
      }
      next = setTimeout(() => void look(), working ? 4000 : 20_000);
    };
    void look();
    return () => { left = true; clearTimeout(next); };
  }, [place, working]); // eslint-disable-line react-hooks/exhaustive-deps
  return found && found.place === place ? found.items : [];
}

function useGlimpse(item: MediaItem): Glimpse | null {
  const src = source(item);
  const [found, setFound] = useState<{ src: string; glimpse: Glimpse } | null>(null);
  useEffect(() => {
    if (item.kind === 'image') return;
    let left = false;
    void glimpseOf(src, item.kind).then((glimpse) => { if (!left) setFound({ src, glimpse }); });
    return () => { left = true; };
  }, [src, item.kind]);
  return found?.src === src ? found.glimpse : null;
}

function Picture({ item }: { item: MediaItem }) {
  const src = source(item);
  const frame = useGlimpse(item)?.picture;
  if (item.kind === 'image') return <img src={src} alt="" loading="lazy" className="size-full object-contain" />;
  return <>{frame && <img src={frame} alt="" className="size-full object-contain" />}<span className="absolute inset-0 grid place-items-center"><span className="grid size-9 place-items-center rounded-full bg-black/60 text-white"><Play className="size-4 fill-current" aria-hidden="true" /></span></span></>;
}

const when = (at: number) => (new Date(at).toDateString() === new Date().toDateString() ? t().media.today(clock(at)) : new Date(at).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }));

/** What the file is, how long it plays and when it was made. */
function About({ item }: { item: MediaItem }) {
  const seconds = useGlimpse(item)?.seconds;
  return <>{[t().media.parts[mediaPart(item)], seconds ? lengthText(seconds) : null, when(item.at)].filter(Boolean).join(' · ')}</>;
}

/** The same on a card, each fact on a line with its name in front. */
function Facts({ item, className }: { item: MediaItem; className?: string }) {
  const s = t().media;
  const glimpse = useGlimpse(item);
  const facts = [
    [s.name[item.kind], nameOf(item.file)],
    ...(item.kind === 'image' ? [] : [[s.length[item.kind], glimpse ? (glimpse.seconds ? lengthText(glimpse.seconds) : '–') : '…']]),
    [s.day, new Date(item.at).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })],
    [s.time, clock(item.at)],
  ];
  return <span className={cn('block space-y-0.5 text-xs', className)}>{facts.map(([name, value]) => <span key={name} className="block break-words"><span className="text-muted-foreground">{name}:</span> <strong className="font-semibold">{value}</strong></span>)}</span>;
}

/** Only one sound at a time. */
const playAlone = (own: HTMLMediaElement) => { for (const other of document.querySelectorAll<HTMLMediaElement>('audio, video')) if (other !== own) other.pause(); };

export function MediaPanel({ items, bare, few = 6 }: { items: MediaItem[]; bare?: boolean; few?: number }) {
  const s = t().media;
  const [kind, setKind] = useState<MediaKind | 'all'>('all');
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const kinds = (['image', 'video', 'sound'] as const).filter((one) => items.some((item) => item.kind === one));
  const chosen = kind !== 'all' && kinds.includes(kind) ? kind : 'all';
  const wanted = chosen === 'all' ? items : items.filter((item) => item.kind === chosen);
  const seen = wanted.filter((item) => item.kind !== 'sound');
  const sounds = wanted.filter((item) => item.kind === 'sound');
  const shown = <T,>(list: T[]) => (all ? list : list.slice(0, few));
  const more = wanted.length - shown(seen).length - shown(sounds).length;
  const at = seen.findIndex((item) => item.file === open);
  const current = seen[at];
  const step = (by: number) => { const next = seen[at + by]; if (next) setOpen(next.file); };
  const onKeyDown = (event: KeyboardEvent) => {
    // In a video the arrows belong to its time line.
    if ((event.target as HTMLElement).tagName === 'VIDEO') return;
    if (event.key === 'ArrowLeft') step(-1);
    if (event.key === 'ArrowRight') step(1);
  };

  if (!items.length) return bare ? <Empty>{s.empty}</Empty> : null;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {!bare && <Title>{s.title}</Title>}
        {kinds.length > 1 && <Segmented label={s.title} value={chosen} onChange={setKind} options={[['all', s.all], ...kinds.map((one) => [one, s.kinds[one]] as const)]} />}
      </div>
      {seen.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 @lg:grid-cols-3">
          {shown(seen).map((item) => (
            <li key={item.file}>
              <button type="button" aria-label={s.open(nameOf(item.file))} onClick={() => setOpen(item.file)} className="group block w-full rounded-lg border bg-cell p-1 text-left hover:border-strong">
                <span className="relative block aspect-video overflow-hidden rounded-md bg-black/85"><Picture item={item} /><span className="absolute bottom-1 left-1 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-medium text-white">{s.parts[mediaPart(item)]}</span></span>
                <Facts item={item} className="px-1 pt-1.5 pb-0.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {sounds.length > 0 && (
        <ul className={cn('grid gap-2 @xl:grid-cols-2', seen.length > 0 && 'mt-3')}>
          {shown(sounds).map((item) => (
            <li key={item.file} className="rounded-lg border bg-cell px-2.5 py-2">
              <div className="mb-1.5 flex items-start justify-between gap-2"><Facts item={item} className="min-w-0" /><span className="flex-none rounded border px-1.5 py-0.5 text-[11px] text-muted-foreground">{s.parts[mediaPart(item)]}</span></div>
              <audio key={item.at} src={source(item)} controls preload="none" aria-label={nameOf(item.file)} className="h-9 w-full" onPlay={(event) => playAlone(event.currentTarget)} />
            </li>
          ))}
        </ul>
      )}
      {(more > 0 || (all && wanted.length > few)) && <Button className="mt-3" onClick={() => setAll(!all)}>{all ? s.fewer : s.more(more)}</Button>}

      <Dialog open={!!current} onOpenChange={(on) => { if (!on) setOpen(null); }}>
        {current && (
          <DialogContent showCloseButton={false} aria-describedby={undefined} onKeyDown={onKeyDown} className="max-h-[96dvh] w-fit max-w-[96vw] gap-2 border-border bg-card p-3 text-sm sm:max-w-[96vw]">
            <div className="flex items-center gap-2">
              <DialogTitle className="min-w-0 flex-1 truncate text-sm font-semibold">{nameOf(current.file)} <span className="font-normal text-muted-foreground"><About item={current} /></span></DialogTitle>
              {seen.length > 1 && <>
                <Button size="icon-sm" aria-label={s.previous} title={s.previous} disabled={at === 0} onClick={() => step(-1)}><ChevronLeft /></Button>
                <Button size="icon-sm" aria-label={s.next} title={s.next} disabled={at === seen.length - 1} onClick={() => step(1)}><ChevronRight /></Button>
              </>}
              <Button size="icon-sm" aria-label={s.close} title={s.close} onClick={() => setOpen(null)}><X /></Button>
            </div>
            {current.kind === 'video'
              ? <video key={source(current)} src={source(current)} controls autoPlay onPlay={(event) => playAlone(event.currentTarget)} className="mx-auto max-h-[84dvh] max-w-full rounded-lg bg-black" />
              : <img key={source(current)} src={source(current)} alt={nameOf(current.file)} className="mx-auto max-h-[84dvh] max-w-full rounded-lg object-contain" />}
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
