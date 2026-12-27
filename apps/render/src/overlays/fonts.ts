import '@fontsource-variable/onest/wght.css';
import { useEffect, useState } from 'react';
import { cancelRender, continueRender, delayRender, staticFile } from 'remotion';
import type { FontRole, LookStyle } from '../types';

/** The font of a role: the channel's own, with Onest behind it for letters it does not have; without one, Onest. */
export function fontOf(style: LookStyle, role: FontRole): { family: string; weight: number } {
  return style.fonts[role] ? { family: `"Look ${role}", "Onest Variable", sans-serif`, weight: 400 } : { family: '"Onest Variable", sans-serif', weight: role === 'display' ? 800 : 600 };
}

const loading = new Map<string, Promise<void>>();
/** Loads the fonts once. `text` is everything that will be written, so the letters of every language are there. */
export function loadFonts(style: LookStyle, text: string): Promise<void> {
  const key = JSON.stringify([style.fonts, text]);
  const started = loading.get(key);
  if (started) return started;
  const own = Object.entries(style.fonts).map(async ([role, font]) => {
    try {
      const face = await new FontFace(`Look ${role}`, `url("${staticFile(font.src)}")`).load();
      document.fonts.add(face);
    } catch { throw new Error(`The font "${font.family}" (fonts.${role} in look.json) could not be loaded.`); }
  });
  const spare = [600, 800].map(async (weight) => {
    const faces = await document.fonts.load(`${weight} 40px "Onest Variable"`, text || 'A');
    if (!faces.length) throw new Error('The font Onest could not be loaded.');
  });
  const all = Promise.all([...own, ...spare]).then(() => undefined);
  loading.set(key, all);
  return all;
}

/** True once the fonts are there. No frame is drawn before that, and a font that fails stops the render. */
export function useFonts(style: LookStyle, text: string): boolean {
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender('Fonts of the look'));
  useEffect(() => {
    loadFonts(style, text).then(() => { setReady(true); continueRender(handle); }).catch((error) => cancelRender(error));
  }, [handle, style, text]);
  return ready;
}

let canvas: CanvasRenderingContext2D | null = null;
/** Width of a line at a font size of 1. */
export function lineWidth(style: LookStyle, role: FontRole, text: string): number {
  canvas ??= document.createElement('canvas').getContext('2d')!;
  const { family, weight } = fontOf(style, role);
  canvas.font = `${weight} 200px ${family}`;
  return canvas.measureText(text).width / 200;
}
