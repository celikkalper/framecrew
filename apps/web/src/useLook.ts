import { useSyncExternalStore } from 'react';
import { firstLook, fonts, lookOf, palettes, type Look } from './looks';

/** The look stands on <html data-look="palette font">. FrameCrew Desktop writes its own choice there; in a browser it is the one chosen here. */
const storageKey = 'channel-office.look';
const root = document.documentElement;
const written = ({ palette, font }: Look): string => `${palette} ${font}`;
const looks = new Map(palettes.flatMap(({ id: palette }) => fonts.map(({ id: font }) => ({ palette, font }))).map((look) => [written(look), look]));

function saved(): Look {
  try { return lookOf(JSON.parse(localStorage.getItem(storageKey) ?? 'null')); } catch { return firstLook; }
}
root.dataset.look ??= written(saved());

export function setLook(look: Look) {
  try { localStorage.setItem(storageKey, JSON.stringify(look)); } catch { /* storage unavailable */ }
  root.dataset.look = written(look);
}

const subscribe = (changed: () => void) => {
  const watch = new MutationObserver(changed);
  watch.observe(root, { attributeFilter: ['data-look'] });
  return () => watch.disconnect();
};
/** One object per look, so an unchanged look draws nothing anew. */
export const useLook = (): Look => useSyncExternalStore(subscribe, () => looks.get(root.dataset.look ?? '') ?? looks.get(written(firstLook))!);
