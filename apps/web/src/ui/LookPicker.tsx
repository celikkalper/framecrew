import type { CSSProperties } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { coloursOf, fontOf, fonts, seeds, withPalette, type TimeOfDay } from '../looks';
import { themes } from '../themes';
import { setLook, useLook } from '../useLook';
import { pick } from '../i18n/lang';
import { t } from '../i18n/strings';

/** The palettes and fonts to choose from; a click shows the choice at once. */
export function LookPicker({ time, onClose }: { time: TimeOfDay; onClose: () => void }) {
  const s = t();
  const look = useLook();
  return (
    <Dialog open onOpenChange={(on) => { if (!on) onClose(); }}>
      <DialogContent aria-describedby={undefined} className="max-h-[90dvh] gap-3 overflow-y-auto bg-card p-4 text-sm sm:max-w-lg">
        <DialogTitle className="text-lg font-bold">{s.look}</DialogTitle>
        <label className="flex items-center justify-between gap-2 font-semibold">{s.font}
          <NativeSelect size="sm" value={look.font} onChange={(event) => setLook({ ...look, font: event.target.value })}>
            {fonts.map(({ id, name, family }) => <NativeSelectOption key={id} value={id} style={{ fontFamily: family }}>{name}</NativeSelectOption>)}
          </NativeSelect>
        </label>
        {([[s.palette, seeds], [s.themes, themes]] as const).map(([title, group]) => (
          <div key={title} role="group" aria-label={title} className="grid gap-1.5">
            <h3 className="font-semibold">{title}</h3>
            <div className="flex flex-wrap gap-1.5">
              {group.map((palette) => {
                const c = coloursOf(palette, time);
                return (
                  <button key={palette.id} type="button" aria-pressed={look.palette === palette.id} onClick={() => setLook(withPalette(look, palette.id))} style={{ fontFamily: fontOf(palette) }} className="flex h-7 items-center gap-1.5 rounded-md border bg-cell px-2 text-xs font-medium hover:bg-accent aria-pressed:border-foreground aria-pressed:bg-selected max-lg:h-9">
                    <span className="flex -space-x-1" aria-hidden="true">{[c.background, c.selected, c.main ?? c.strong].map((colour, n) => <span key={n} className="size-3 rounded-full border border-foreground/25 bg-(--shade)" style={{ '--shade': colour } as CSSProperties} />)}</span>
                    {pick(palette.name[0], palette.name[1])}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </DialogContent>
    </Dialog>
  );
}
