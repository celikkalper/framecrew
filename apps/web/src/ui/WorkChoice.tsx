import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { t } from '../i18n/strings';
import { saveWork } from '../live/liveConnection';
import type { Social } from '../live/liveJobs';
import { placesOf, works, type Work } from '../live/sides';
import { Actions, Hint, Notice, Panel, Title } from './kit';
import { PlatformLogo } from './PlatformLogo';

const Logos = ({ places }: { places: Social[] }) => <span className="flex flex-none items-center gap-1.5">{places.map((id) => <PlatformLogo key={id} id={id} />)}</span>;

/** The first question of a new office: YouTube, social media or both. */
export function WorkChoice({ current, onDone }: { current: Work | null; /** Only when it is asked again. */ onDone?: () => void }) {
  const s = t();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const choose = (work: Work) => {
    setBusy(true); setFailed(false);
    saveWork(work).then(() => onDone?.(), () => setFailed(true)).finally(() => setBusy(false));
  };
  return (
    <Panel>
      <Title>{s.officeWork.ask}</Title>
      <Hint>{s.officeWork.help}</Hint>
      <ul className="mt-3 grid gap-2">
        {works.map((work) => {
          const [name, meaning] = s.officeWork[work];
          return (
            <li key={work}>
              <button type="button" disabled={busy} aria-pressed={current === work} onClick={() => choose(work)} className="flex w-full items-center gap-3 rounded-lg border bg-cell px-3.5 py-3 text-left transition-colors hover:border-strong hover:bg-accent disabled:opacity-60 aria-pressed:border-strong aria-pressed:bg-selected">
                <span className="min-w-0 flex-1"><strong className="block text-sm font-semibold">{name}</strong><span className="text-[13px] text-muted-foreground">{meaning}</span></span>
                <Logos places={placesOf(work)} />
              </button>
            </li>
          );
        })}
      </ul>
      {failed && <Notice error role="alert">{s.officeWork.failed}</Notice>}
      {onDone && <Actions><Button onClick={onDone}>{s.cancel}</Button></Actions>}
    </Panel>
  );
}

/** What was chosen, with a way to change it. */
export function WorkLine({ work, onChange }: { work: Work; onChange: () => void }) {
  const s = t();
  return (
    <div className="my-3 flex items-center justify-between gap-3 rounded-lg border bg-cell px-3 py-2">
      <span className="grid"><small className="text-xs text-muted-foreground">{s.officeWork.here}</small><strong className="text-sm font-semibold">{s.officeWork[work][0]}</strong></span>
      <Button className="flex-none" onClick={onChange}>{s.officeWork.change}</Button>
    </div>
  );
}
