import type { BoardOverlay, BoardLine, CaptionStyle, CounterOverlay, FontRole, LookStyle, Overlay, OverlayBox, Scene, SourceOverlay, StickerOverlay, VideoProps } from '../types';
import { lineWidth, loadFonts } from './fonts';

/** Sizes are parts of the shorter side, so they hold for landscape and vertical alike. */
export const STICKER = { text: 0.135, leastText: 0.045, sub: 0.046, leastSub: 0.029, padX: 0.043, padTop: 0.022, padBottom: 0.026, gap: 0.007, border: 0.0083, shadow: 0.012 };
export const BOARD = { title: 0.0556, line: 0.05, total: 0.065, height: 1.36, gap: 0.05, padX: 0.0426, padTop: 0.026, padBottom: 0.032, border: 0.02, outline: 0.0074, rule: 0.03, least: 0.56 };
export const COUNTER = { width: 0.42, label: 0.041, leastLabel: 0.028, number: 0.056, goal: 0.039, bar: 0.03, padX: 0.026, padY: 0.016, gap: 0.01, border: 0.0074, shadow: 0.0095 };
export const SOURCE = { text: 0.03, least: 0.022, padX: 0.0185, padY: 0.0055, side: 0.037, bottom: 0.022 };
/** Space kept free at the edge of the screen. */
const EDGE = 0.03;

interface Screen { width: number; height: number; unit: number; tall: boolean }
const screenOf = (width: number, height: number): Screen => ({ width, height, unit: Math.min(width, height), tall: height > width });
/** What fits around a middle point without leaving the screen. */
const room = (at: number, side: number, unit: number) => 2 * (Math.min(at, 100 - at) / 100) * side - 2 * EDGE * unit;
/** Width and height a leaning box takes up. */
const leaning = (width: number, height: number, degrees: number) => { const lean = (Math.abs(degrees) * Math.PI) / 180; return [width * Math.cos(lean) + height * Math.sin(lean), height * Math.cos(lean) + width * Math.sin(lean)] as const; };

export interface StickerSize { text: number; sub: number; width: number; height: number }
/** How big a sticker may be written where it stands, or null when it cannot be read there without leaving the screen. */
export function stickerSize(overlay: StickerOverlay, style: LookStyle, screenWidth: number, screenHeight: number): StickerSize | null {
  const { width, height, unit, tall } = screenOf(screenWidth, screenHeight);
  const mostWidth = Math.min(room(overlay.x, width, unit), width * (tall ? 0.86 : 0.5));
  const mostHeight = room(overlay.y, height, unit);
  const textWidth = lineWidth(style, 'display', overlay.text);
  const subWidth = overlay.sub ? lineWidth(style, 'hand', overlay.sub) : 0;
  for (let scale = 1; scale > 0.2; scale -= 0.02) {
    const text = Math.max(STICKER.leastText, STICKER.text * scale) * unit;
    const sub = overlay.sub ? Math.max(STICKER.leastSub, STICKER.sub * Math.min(1, scale * 1.35)) * unit : 0;
    const boxWidth = Math.max(textWidth * text, subWidth * sub) + 2 * (STICKER.padX + STICKER.border) * unit;
    const boxHeight = text + (sub ? sub * 1.1 + STICKER.gap * unit : 0) + (STICKER.padTop + STICKER.padBottom + 2 * STICKER.border) * unit;
    const [outerWidth, outerHeight] = leaning(boxWidth, boxHeight, overlay.tilt);
    const shadow = 2 * STICKER.shadow * unit;
    if (outerWidth + shadow <= mostWidth && outerHeight + shadow <= mostHeight) return { text, sub, width: boxWidth, height: boxHeight };
  }
  return null;
}

export interface BoardSize { scale: number; width: number; height: number; left: number; top: number }
/** A board hangs from the top edge unless `y` puts its middle somewhere. */
export function boardSize(overlay: BoardOverlay, style: LookStyle, screenWidth: number, screenHeight: number): BoardSize | null {
  const { width, height, unit, tall } = screenOf(screenWidth, screenHeight);
  const mostWidth = Math.min(room(overlay.x, width, unit), width * (tall ? 0.92 : 0.6));
  const top = height * 0.09;
  const mostHeight = overlay.y === undefined ? height - top - EDGE * unit : room(overlay.y, height, unit);
  const lineOf = ({ text, value }: BoardLine, role: FontRole, size: number) => lineWidth(style, role, text) * size + (value ? lineWidth(style, role, value) * size + BOARD.gap : 0);
  const inner = Math.max(0.52, overlay.title ? lineWidth(style, 'display', overlay.title) * BOARD.title : 0, ...overlay.lines.map((line) => lineOf(line, 'hand', BOARD.line)), overlay.total ? lineOf(overlay.total, 'display', BOARD.total) : 0) * 1.01;
  const tallness = (overlay.title ? BOARD.title * 1.2 + BOARD.rule : 0) + overlay.lines.length * BOARD.line * BOARD.height + (overlay.total ? BOARD.total * BOARD.height : 0) + BOARD.padTop + BOARD.padBottom + 2 * BOARD.border;
  for (let scale = 1; scale >= BOARD.least; scale -= 0.02) {
    const boxWidth = (inner + 2 * (BOARD.padX + BOARD.border)) * unit * scale;
    const boxHeight = tallness * unit * scale;
    const [outerWidth, outerHeight] = leaning(boxWidth, boxHeight, overlay.tilt);
    const frame = 2 * BOARD.outline * unit * scale;
    if (outerWidth + frame > mostWidth || outerHeight + frame > mostHeight) continue;
    return { scale, width: boxWidth, height: boxHeight, left: (width * overlay.x) / 100 - boxWidth / 2, top: overlay.y === undefined ? top : (height * overlay.y) / 100 - boxHeight / 2 };
  }
  return null;
}

export interface CounterSize { label: number; width: number; height: number; left: number; top: number }
/** The counter sits in the top right corner unless x and y say otherwise. */
export function counterSize(overlay: CounterOverlay, style: LookStyle, screenWidth: number, screenHeight: number): CounterSize | null {
  const { width, height, unit } = screenOf(screenWidth, screenHeight);
  const boxWidth = COUNTER.width * unit;
  const boxHeight = (COUNTER.number + COUNTER.gap + COUNTER.bar + 2 * (COUNTER.padY + COUNTER.border)) * unit;
  const digits = (value: number) => lineWidth(style, 'display', formatNumber(value, overlay));
  const numbers = Math.max(digits(overlay.start), digits(overlay.end)) * COUNTER.number + lineWidth(style, 'display', ` / ${formatNumber(overlay.goal, overlay)}`) * COUNTER.goal;
  const free = boxWidth / unit - 2 * (COUNTER.padX + COUNTER.border) - numbers - 0.018;
  const label = Math.min(COUNTER.label, free / Math.max(0.01, lineWidth(style, 'hand', overlay.label)));
  const x = overlay.x === undefined ? width - boxWidth - 0.05 * unit : (width * overlay.x) / 100 - boxWidth / 2;
  const y = overlay.y === undefined ? (height > width ? height * 0.08 : 0.05 * unit) : (height * overlay.y) / 100 - boxHeight / 2;
  if (label < COUNTER.leastLabel || x < 0 || y < 0 || x + boxWidth > width || y + boxHeight > height) return null;
  return { label: label * unit, width: boxWidth, height: boxHeight, left: x, top: y };
}
export const formatNumber = (value: number, { start, end, goal }: CounterOverlay) => ([start, end, goal].every(Number.isInteger) ? String(Math.floor(value + 1e-6)) : value.toFixed(1));

/** How far up from the bottom edge the burned-in caption of a scene reaches; 0 without one there. */
function captionTop(text: string | undefined, look: CaptionStyle, { width, height, unit, tall }: Screen): number {
  if (!text || look === 'words' || look === 'top-box') return 0;
  const size = unit * (tall ? 0.05 : 0.046);
  const pen = document.createElement('canvas').getContext('2d')!;
  pen.font = `${look === 'shadow' ? 800 : 600} ${size}px Arial, Helvetica, sans-serif`;
  const [padX, padY] = { box: [0.8, 0.4], shadow: [0, 0], bar: [1, 0.5], pill: [1.1, 0.3] }[look];
  const most = width * (look === 'bar' ? 1 : 0.8) - 2 * padX * size;
  let lines = 1;
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (pen.measureText(next).width > most && line) { lines += 1; line = word; } else line = next;
  }
  return (look === 'bar' ? 0 : tall ? height * 0.14 : width * 0.05) + (lines * 1.3 + 2 * padY) * size;
}

export interface SourceSize { text: number; width: number; height: number; left: number; bottom: number }
/** The strip lies at the very bottom; a burned-in caption lifts it, and in a vertical video it stays clear of the app's own buttons. */
export function sourceSize(overlay: SourceOverlay, style: LookStyle, screenWidth: number, screenHeight: number, caption: string | undefined, look: CaptionStyle): SourceSize | null {
  const screen = screenOf(screenWidth, screenHeight);
  const { width, height, unit, tall } = screen;
  const most = width - 2 * (SOURCE.side + SOURCE.padX) * unit;
  const text = Math.min(SOURCE.text * unit, most / lineWidth(style, 'hand', overlay.text));
  if (text < SOURCE.least * unit) return null;
  const lifted = captionTop(caption, look, screen);
  return { text, width: lineWidth(style, 'hand', overlay.text) * text + 2 * SOURCE.padX * unit, height: text * 1.25 + 2 * SOURCE.padY * unit, left: SOURCE.side * unit, bottom: lifted ? lifted + SOURCE.bottom * unit * 0.6 : tall ? height * 0.14 : SOURCE.bottom * unit };
}

export const wordsOf = (scenes: Scene[]) => JSON.stringify(scenes.flatMap((scene) => scene.overlays ?? []));

/** Before the first frame: every overlay is measured with the real fonts. One that does not fit stops the render instead of being cut. */
export async function measureOverlays({ scenes, captions, captionStyle = 'box' }: VideoProps, style: LookStyle, width: number, height: number): Promise<OverlayBox[]> {
  await loadFonts(style, wordsOf(scenes));
  const tooBig: { scene: string; type: string; text: string }[] = [];
  const boxes = scenes.flatMap((scene) => (scene.overlays ?? []).flatMap((overlay, index) => {
    const box = boxOf(overlay, style, width, height, captions ? scene.text : undefined, captionStyle);
    if (box) return [{ scene: scene.id, index, ...box }];
    tooBig.push({ scene: scene.id, type: overlay.type, text: overlay.type === 'board' ? overlay.title ?? overlay.lines[0]!.text : overlay.type === 'counter' ? overlay.label : overlay.text });
    return [];
  }));
  // render.mjs turns this into a sentence in the office's language.
  if (tooBig.length) throw new Error(`OVERLAYFIT ${JSON.stringify(tooBig)}`);
  return boxes;
}

function boxOf(overlay: Overlay, style: LookStyle, width: number, height: number, caption: string | undefined, look: CaptionStyle) {
  const frame = (left: number, top: number, wide: number, high: number) => ({ left: Math.round(left), top: Math.round(top), right: Math.round(left + wide), bottom: Math.round(top + high) });
  if (overlay.type === 'sticker') {
    const size = stickerSize(overlay, style, width, height);
    return size && frame((width * overlay.x) / 100 - size.width / 2, (height * overlay.y) / 100 - size.height / 2, size.width, size.height);
  }
  if (overlay.type === 'source') {
    const size = sourceSize(overlay, style, width, height, caption, look);
    return size && frame(size.left, height - size.bottom - size.height, size.width, size.height);
  }
  const size = overlay.type === 'board' ? boardSize(overlay, style, width, height) : counterSize(overlay, style, width, height);
  return size && frame(size.left, size.top, size.width, size.height);
}
