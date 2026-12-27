import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { t } from '../i18n/strings';

const arrow = 'absolute inset-y-0 z-10 my-auto grid size-8 cursor-pointer place-content-center rounded-full border border-edge bg-card text-foreground shadow-sm hover:bg-accent';
/** A press that moves less than this is a click. */
const slack = 6;

/** A row that can be wider than the screen: it moves by finger, mouse wheel and drag, and with an arrow on each side that hides something. */
export function Sideways({ className, children }: { className?: string; children: ReactNode }) {
  const s = t();
  const row = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  const drag = useRef<{ x: number; from: number; held: boolean; moved: boolean } | null>(null);

  useEffect(() => {
    const element = row.current!;
    const look = () => {
      const left = element.scrollLeft > 4;
      const right = element.scrollLeft + element.clientWidth < element.scrollWidth - 4;
      setMore((before) => (before.left === left && before.right === right ? before : { left, right }));
    };
    const turn = (event: WheelEvent) => {
      if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      const before = element.scrollLeft;
      element.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 32 : 1);
      // At its end the page scrolls on.
      if (element.scrollLeft !== before) event.preventDefault();
    };
    look();
    element.addEventListener('scroll', look, { passive: true });
    element.addEventListener('wheel', turn, { passive: false });
    const sizes = new ResizeObserver(look);
    const watch = () => { sizes.disconnect(); for (const part of [element, ...element.children]) sizes.observe(part); look(); };
    const parts = new MutationObserver(watch);
    watch();
    parts.observe(element, { childList: true });
    return () => { element.removeEventListener('scroll', look); element.removeEventListener('wheel', turn); sizes.disconnect(); parts.disconnect(); };
  }, []);

  const step = (way: 1 | -1) => row.current!.scrollBy({ left: way * Math.max(160, row.current!.clientWidth * 0.7), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    if (!held?.held) return;
    if (!held.moved && Math.abs(event.clientX - held.x) < slack) return;
    if (!held.moved) { held.moved = true; event.currentTarget.setPointerCapture(event.pointerId); }
    event.currentTarget.scrollLeft = held.from - (event.clientX - held.x);
  };
  // The arrows only repeat what the keyboard does already: Tab brings every button into view.
  return (
    <div className="relative">
      <div ref={row} className={cn('flex overflow-x-auto [scrollbar-width:none]', className)}
        onPointerDown={(event) => { drag.current = event.pointerType === 'mouse' && event.button === 0 ? { x: event.clientX, from: event.currentTarget.scrollLeft, held: true, moved: false } : null; }}
        onPointerMove={move}
        onPointerLeave={() => { if (!drag.current?.moved) drag.current = null; }}
        onPointerUp={() => { if (drag.current) drag.current.held = false; }}
        onPointerCancel={() => { drag.current = null; }}
        // The click that ends a drag may come late; it must not choose what lies under it. One from the keyboard has no detail.
        onClickCapture={(event) => { if (drag.current?.moved && event.detail > 0) { event.preventDefault(); event.stopPropagation(); } drag.current = null; }}
        onDragStart={(event) => event.preventDefault()}>
        {children}
      </div>
      {more.left && <button type="button" tabIndex={-1} className={cn(arrow, 'left-0')} aria-label={s.scrollLeft} title={s.scrollLeft} onClick={() => step(-1)}><ChevronLeft className="size-4.5" aria-hidden="true" /></button>}
      {more.right && <button type="button" tabIndex={-1} className={cn(arrow, 'right-0')} aria-label={s.scrollRight} title={s.scrollRight} onClick={() => step(1)}><ChevronRight className="size-4.5" aria-hidden="true" /></button>}
    </div>
  );
}
