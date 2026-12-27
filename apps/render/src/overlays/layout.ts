import type { LookStyle, Overlay, Scene } from '../types';
import { lineWidth, loadFonts } from './fonts';

/** Sizes are parts of the shorter side, so they hold for landscape and vertical alike. */
export const STICKER = { text: 0.135, leastText: 0.045, sub: 0.046, leastSub: 0.029, padX: 0.043, padTop: 0.022, padBottom: 0.026, gap: 0.007, border: 0.0083, shadow: 0.012 };
/** Space kept free at the edge of the screen. */
const EDGE = 0.03;

export interface StickerSize { text: number; sub: number; width: number; height: number }

/** How big a sticker may be written where it stands, or null when it cannot be read there without leaving the screen. */
export function stickerSize(overlay: Overlay, style: LookStyle, width: number, height: number): StickerSize | null {
  const unit = Math.min(width, height);
  const room = (at: number, side: number) => 2 * (Math.min(at, 100 - at) / 100) * side - 2 * EDGE * unit;
  const mostWidth = Math.min(room(overlay.x, width), width * (height > width ? 0.86 : 0.5));
  const mostHeight = room(overlay.y, height);
  const textWidth = lineWidth(style, 'display', overlay.text);
  const subWidth = overlay.sub ? lineWidth(style, 'hand', overlay.sub) : 0;
  const lean = (Math.abs(overlay.tilt) * Math.PI) / 180;
  for (let scale = 1; scale > 0.2; scale -= 0.02) {
    const text = Math.max(STICKER.leastText, STICKER.text * scale) * unit;
    const sub = overlay.sub ? Math.max(STICKER.leastSub, STICKER.sub * Math.min(1, scale * 1.35)) * unit : 0;
    const inner = Math.max(textWidth * text, subWidth * sub);
    const boxWidth = inner + 2 * (STICKER.padX + STICKER.border) * unit;
    const boxHeight = text + (sub ? sub * 1.1 + STICKER.gap * unit : 0) + (STICKER.padTop + STICKER.padBottom + 2 * STICKER.border) * unit;
    const shadow = STICKER.shadow * unit;
    if (boxWidth * Math.cos(lean) + boxHeight * Math.sin(lean) + 2 * shadow <= mostWidth && boxHeight * Math.cos(lean) + boxWidth * Math.sin(lean) + 2 * shadow <= mostHeight) return { text, sub, width: boxWidth, height: boxHeight };
  }
  return null;
}

export const wordsOf = (scenes: Scene[]) => scenes.flatMap((scene) => scene.overlays ?? []).map(({ text, sub }) => `${text} ${sub ?? ''}`).join(' ');

/** Before the first frame: every overlay is measured with the real fonts. One that does not fit stops the render instead of being cut. */
export async function checkOverlays(scenes: Scene[], style: LookStyle, width: number, height: number): Promise<void> {
  await loadFonts(style, wordsOf(scenes));
  const tooBig = scenes.flatMap((scene) => (scene.overlays ?? []).filter((overlay) => !stickerSize(overlay, style, width, height)).map(({ text, x, y }) => ({ scene: scene.id, text, x, y })));
  // render.mjs turns this into a sentence in the office's language.
  if (tooBig.length) throw new Error(`OVERLAYFIT ${JSON.stringify(tooBig)}`);
}
