/**
 * The looks a user can choose: a palette and a font. The same file is in FrameCrew Desktop (src/shared/looks.ts); keep the two alike.
 * A palette is a few numbers and every colour of day and night is worked out from them (OKLCH: lightness, strength, hue), so each
 * one keeps the same steps of depth and the same contrast. A new palette is one more line; looks.test.ts checks how well it reads.
 * What a colour means stays the same in all of them: red for approvals, green for done, amber for work.
 * Whole themes with their own font, corners and shadow stand in themes.ts.
 */
import { themes, type Theme } from './themes';

export type TimeOfDay = 'day' | 'night';
interface Seeds {
  id: string;
  name: readonly [tr: string, en: string];
  /** Surfaces: their hue and how strong it is. */
  hue: number; tint: number;
  /** Buttons that stand out. */
  strongHue: number; strongTint: number;
  /** How light the page is, by day and by night. */
  day: number; night: number;
  /** Black on white and white on black, with clear outlines. */
  sharp?: true;
}

export const seeds: readonly Seeds[] = [
  // The first one is what styles.css says; its numbers are here for the pictures of it.
  { id: 'office', name: ['Ofis', 'Office'], hue: 203, tint: 0.045, strongHue: 205, strongTint: 0.045, day: 0.84, night: 0.265 },
  { id: 'graphite', name: ['Grafit', 'Graphite'], hue: 255, tint: 0.007, strongHue: 255, strongTint: 0.03, day: 0.925, night: 0.215 },
  { id: 'ocean', name: ['Okyanus', 'Ocean'], hue: 250, tint: 0.045, strongHue: 250, strongTint: 0.1, day: 0.88, night: 0.235 },
  { id: 'forest', name: ['Orman', 'Forest'], hue: 155, tint: 0.036, strongHue: 155, strongTint: 0.085, day: 0.88, night: 0.235 },
  { id: 'sand', name: ['Kum', 'Sand'], hue: 82, tint: 0.03, strongHue: 70, strongTint: 0.09, day: 0.915, night: 0.235 },
  { id: 'rose', name: ['Gül kurusu', 'Dusty rose'], hue: 355, tint: 0.03, strongHue: 350, strongTint: 0.08, day: 0.895, night: 0.24 },
  { id: 'lavender', name: ['Lavanta', 'Lavender'], hue: 298, tint: 0.042, strongHue: 295, strongTint: 0.095, day: 0.885, night: 0.24 },
  { id: 'black', name: ['Siyah', 'Black'], hue: 260, tint: 0.004, strongHue: 235, strongTint: 0.09, day: 0.955, night: 0.13 },
  { id: 'contrast', name: ['Yüksek karşıtlık', 'High contrast'], hue: 255, tint: 0, strongHue: 255, strongTint: 0.02, day: 0.94, night: 0.1, sharp: true },
];
export type Palette = Seeds | Theme;
export const palettes: readonly Palette[] = [...seeds, ...themes];

/** Their files are imported in fontFiles.ts; a page loads only those of the font it shows. */
export const fonts: readonly { id: string; name: string; family: string }[] = [
  { id: 'onest', name: 'Onest', family: "'Onest Variable', system-ui, sans-serif" },
  { id: 'inter', name: 'Inter', family: "'Inter Variable', system-ui, sans-serif" },
  { id: 'manrope', name: 'Manrope', family: "'Manrope Variable', system-ui, sans-serif" },
  { id: 'figtree', name: 'Figtree', family: "'Figtree Variable', system-ui, sans-serif" },
  { id: 'montserrat', name: 'Montserrat', family: "'Montserrat Variable', system-ui, sans-serif" },
  { id: 'poppins', name: 'Poppins', family: "'Poppins', system-ui, sans-serif" },
  { id: 'outfit', name: 'Outfit', family: "'Outfit Variable', system-ui, sans-serif" },
  { id: 'dm-sans', name: 'DM Sans', family: "'DM Sans Variable', system-ui, sans-serif" },
  { id: 'jakarta', name: 'Plus Jakarta Sans', family: "'Plus Jakarta Sans Variable', system-ui, sans-serif" },
  { id: 'open-sans', name: 'Open Sans', family: "'Open Sans Variable', system-ui, sans-serif" },
  { id: 'oxanium', name: 'Oxanium', family: "'Oxanium Variable', system-ui, sans-serif" },
  { id: 'source-serif', name: 'Source Serif 4', family: "'Source Serif 4 Variable', Georgia, serif" },
  { id: 'baskerville', name: 'Libre Baskerville', family: "'Libre Baskerville Variable', Georgia, serif" },
  { id: 'geist-mono', name: 'Geist Mono', family: "'Geist Mono Variable', Consolas, monospace" },
  { id: 'system', name: 'Sistem / System', family: 'system-ui, sans-serif' },
];

const channel = (value: number) => Math.round(255 * Math.min(1, Math.max(0, value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055)));
/** OKLCH as #rrggbb; three.js does not read the colour any other way. */
export function hex(lightness: number, strength: number, hue: number): string {
  const a = strength * Math.cos((hue * Math.PI) / 180), b = strength * Math.sin((hue * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return `#${[4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s].map((value) => channel(value).toString(16).padStart(2, '0')).join('')}`;
}

export type Colours = Record<'background' | 'foreground' | 'card' | 'panel' | 'cell' | 'accent' | 'selected' | 'strong' | 'edge' | 'muted' | 'muted-foreground' | 'border', string>;

const parts = (colour: string) => [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
/** `share` of the second colour in the first. */
export const mix = (first: string, second: string, share: number) => { const to = parts(second); return `#${parts(first).map((value, n) => Math.round(value + (to[n]! - value) * share).toString(16).padStart(2, '0')).join('')}`; };
const light = (colour: string) => parts(colour).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((sum, v, n) => sum + v * [0.2126, 0.7152, 0.0722][n]!, 0);
/** How well two colours stand apart (WCAG): 4.5 is what text needs, 3 an outline. */
export const contrast = (a: string, b: string) => { const [low, high] = [light(a), light(b)].sort((x, y) => x - y); return (high! + 0.05) / (low! + 0.05); };
/** The colour itself where it stands apart far enough from all of `others`, else the nearest one towards `end` that does. */
const apart = (colour: string, others: readonly string[], least: number, end: string) => {
  for (let share = 0; share < 1; share += 0.02) { const tried = mix(colour, end, share); if (others.every((other) => contrast(tried, other) >= least)) return tried; }
  return end;
};

/** The colours with a fixed meaning and the two of the calendar and the statistics, as in styles.css. */
export const inks = {
  day: { primary: '#c9301f', danger: '#b3261e', pass: '#176b4d', work: '#7a5200', calendar: '#24509c', statistics: '#8a2c63' },
  night: { primary: '#ff6a5b', danger: '#ffb4ab', pass: '#7fe0b4', work: '#f0ab2e', calendar: '#8db4f5', statistics: '#f0a3c8' },
} as const;
type Inks = Record<keyof (typeof inks)['day'], string>;
/** A theme's colours in the office's places. Text and surfaces that would be hard to read together are moved apart, as little as needed. */
function fitted(theme: Theme, time: TimeOfDay): Colours & Inks & Record<'main' | 'main-foreground', string> {
  const [background, text, card, secondary, muted, mutedText, chosen, primary, onPrimary, border] = theme[time].split(' ') as [string, string, string, string, string, string, string, string, string, string];
  const end = time === 'day' ? '#000000' : '#ffffff';
  const foreground = apart(text, [background, card], 7, end);
  /** A surface with text on it: `share` is how much of the card's own contrast it has to keep. */
  const under = (surface: string, share: number) => apart(surface, [foreground], Math.max(4.8, contrast(foreground, card) * share), card);
  const accent = under(secondary, 0.75), cell = under(muted, 0.8);
  const highlight = under(chosen, 0.5);
  const selected = contrast(highlight, accent) < 1.1 ? under(mix(card, primary, 0.35), 0.5) : highlight;
  const onMain = contrast(onPrimary, primary) >= 3 ? onPrimary : contrast('#000000', primary) > contrast('#ffffff', primary) ? '#000000' : '#ffffff';
  const surfaces = [card, cell, background, accent];
  const ink = (name: keyof Inks, least: number, on = surfaces) => apart(inks[time][name], on, least, end);
  return {
    background, foreground, card, panel: card, cell, accent, muted: accent, selected, strong: primary, border,
    edge: contrast(border, background) >= 3 ? border : apart(primary, [background], 3, end), 'muted-foreground': apart(mutedText, surfaces, 4.5, end),
    main: apart(primary, [onMain], 4.5, light(onMain) > 0.5 ? '#000000' : '#ffffff'), 'main-foreground': onMain,
    primary: ink('primary', 3, [card, background]), danger: ink('danger', 4.5), pass: ink('pass', 4.5), work: ink('work', 4.5), calendar: ink('calendar', 4.5), statistics: ink('statistics', 4.5),
  };
}

/** The colours of a palette, under their names in styles.css. */
export function coloursOf(palette: Palette, time: TimeOfDay): Colours & Partial<ReturnType<typeof fitted>> {
  return 'font' in palette ? fitted(palette, time) : grown(palette, time);
}
function grown({ hue, tint, strongHue, strongTint, day, night, sharp }: Seeds, time: TimeOfDay): Colours {
  const of = (lightness: number, share = 1) => hex(lightness, tint * share, hue);
  const strong = (lightness: number, share = 1) => hex(lightness, strongTint * share, strongHue);
  if (time === 'day') {
    const muted = of(0.948, 0.28);
    return {
      background: of(day), foreground: sharp ? '#000000' : of(0.26, 0.8), card: '#ffffff', panel: '#ffffff', cell: of(0.97, 0.18), accent: muted, muted,
      selected: strong(0.9, 0.42), strong: strong(0.755), edge: sharp ? '#000000' : strong(0.48), 'muted-foreground': of(sharp ? 0.3 : 0.44, 0.7), border: sharp ? of(0.5) : of(0.855, 0.7),
    };
  }
  const muted = of(night + 0.105, 0.95);
  return {
    background: of(night), foreground: sharp ? '#ffffff' : of(0.965, 0.15), card: of(night + 0.055), panel: of(night + 0.055), cell: of(night + 0.028), accent: muted, muted,
    selected: strong(night + 0.165, 0.7), strong: strong(0.47), edge: sharp ? '#ffffff' : strong(0.74, 0.8), 'muted-foreground': of(sharp ? 0.9 : 0.81, 0.45), border: sharp ? of(0.62) : of(night + 0.13, 0.95),
  };
}

export interface Look { palette: string; font: string }
export const firstLook: Look = { palette: 'office', font: 'onest' };
/** What was saved or sent, with the first look for anything that is not known here. */
export const lookOf = (value: unknown): Look => {
  const { palette, font } = (value && typeof value === 'object' ? value : {}) as Partial<Record<keyof Look, unknown>>;
  return { palette: palettes.find(({ id }) => id === palette)?.id ?? firstLook.palette, font: fonts.find(({ id }) => id === font)?.id ?? firstLook.font };
};
export const paletteOf = (id: string) => palettes.find((palette) => palette.id === id) ?? palettes[0]!;

/** The look after a palette was chosen: a theme brings its font; another font can be chosen after it, and it leaves with the theme. */
export function withPalette(look: Look, id: string): Look {
  const from = paletteOf(look.palette), to = paletteOf(id);
  return { palette: to.id, font: 'font' in to ? to.font : 'font' in from && from.font === look.font ? firstLook.font : look.font };
}

/** The font a theme comes with, for its name in the list. */
export const fontOf = (palette: Palette) => ('font' in palette ? fonts.find(({ id }) => id === palette.font)?.family : undefined);

const plainMono = 'Consolas, Menlo, monospace';
/** Every name `wear` may set, so nothing of the last look stays behind. */
const worn = new Set(Object.keys(fitted(themes[0]!, 'day')));
/** Puts a look on the page. The first palette leaves the colours to styles.css. */
export function wear(style: CSSStyleDeclaration, look: Look, time: TimeOfDay) {
  const palette = paletteOf(look.palette);
  const theme = 'font' in palette ? palette : null;
  const put = (name: string, value?: string) => { if (value) style.setProperty(`--${name}`, value); else style.removeProperty(`--${name}`); };
  const colours: Record<string, string> = palette === palettes[0] ? {} : coloursOf(palette, time);
  for (const name of worn) put(name, colours[name]);
  put('font', look.font === firstLook.font ? undefined : fonts.find(({ id }) => id === look.font)!.family);
  put('mono', theme?.mono && `'${theme.mono}', ${plainMono}`);
  put('round', theme ? `${theme.round}px` : undefined);
  put('raised', theme?.shadow[time]);
  put('tracking', theme?.tracking);
}

/** The terminal of the desktop's chat: dark by day too, because the tools choose their colours for a dark one. */
export function terminalOf(id: string): { background: string; foreground: string; selection: string; mono?: string } {
  const palette = paletteOf(id);
  if (palette === palettes[0]) return { background: '#0b222a', foreground: '#f1f7f5', selection: '#346270' };
  if ('font' in palette) {
    const { background, foreground, selected } = coloursOf(palette, 'night');
    return { background, foreground: apart(foreground, [background], 10, '#ffffff'), selection: selected, mono: palette.mono };
  }
  return { background: hex(Math.max(0.08, palette.night - 0.03), palette.tint, palette.hue), foreground: hex(0.965, palette.tint * 0.15, palette.hue), selection: coloursOf(palette, 'night').strong };
}
