import { describe, expect, it } from 'vitest';
import { coloursOf, contrast, firstLook, fonts, hex, inks, lookOf, palettes, terminalOf, withPalette } from './looks';
import { themes } from './themes';

describe.each(palettes.map((palette) => [palette.id, palette] as const))('the palette %s', (_id, palette) => {
  it.each(['day', 'night'] as const)('can be read by %s', (time) => {
    const c = { ...inks[time], ...coloursOf(palette, time) };
    for (const surface of [c.background, c.card, c.cell, c.accent, c.selected]) expect(contrast(c.foreground, surface)).toBeGreaterThanOrEqual(4.5);
    for (const surface of [c.card, c.cell, c.accent, c.background]) expect(contrast(c['muted-foreground'], surface)).toBeGreaterThanOrEqual(4.5);
    for (const surface of [c.card, c.cell]) for (const colour of [c.danger, c.pass, c.work, c.calendar, c.statistics]) expect(contrast(colour, surface)).toBeGreaterThanOrEqual(4.5);
    // The outline of what waits for the user, and of the buttons on the page.
    for (const surface of [c.card, c.background]) expect(contrast(c.primary, surface)).toBeGreaterThanOrEqual(3);
    expect(contrast(c.edge, c.background)).toBeGreaterThanOrEqual(3);
    // The main button, and what is chosen beside what is not.
    expect(contrast(c['main-foreground'] ?? c.background, c.main ?? c.foreground)).toBeGreaterThanOrEqual(4.5);
    expect(c.selected).not.toBe(c.accent);
  });
  it('has a dark terminal that can be read', () => { const t = terminalOf(palette.id); expect(contrast(t.foreground, t.background)).toBeGreaterThanOrEqual(10); });
});

it('turns OKLCH into the colours a browser shows', () => {
  expect([hex(1, 0, 0), hex(0, 0, 0), hex(0.627955, 0.257683, 29.2339)]).toEqual(['#ffffff', '#000000', '#ff0000']);
});

it('falls back to the first look', () => {
  expect([null, 'x', { palette: 'pink', font: 7 }].map(lookOf)).toEqual([firstLook, firstLook, firstLook]);
  expect(lookOf({ palette: 'sand', font: 'none' })).toEqual({ palette: 'sand', font: 'onest' });
});

it('has every theme whole, each with a font that is here', () => {
  expect(new Set(palettes.map(({ id }) => id)).size).toBe(palettes.length);
  for (const { day, night, font } of themes) {
    for (const colours of [day, night]) expect(colours).toMatch(/^(#[0-9a-f]{6} ){9}#[0-9a-f]{6}$/);
    expect(fonts.map(({ id }) => id)).toContain(font);
  }
});

it('changes the font with the theme, and leaves a font chosen by hand', () => {
  const cyberpunk = withPalette(firstLook, 'cyberpunk');
  expect(cyberpunk).toEqual({ palette: 'cyberpunk', font: 'outfit' });
  expect(withPalette(cyberpunk, 'sand')).toEqual({ palette: 'sand', font: 'onest' });
  expect(withPalette({ palette: 'cyberpunk', font: 'montserrat' }, 'sand')).toEqual({ palette: 'sand', font: 'montserrat' });
  expect(withPalette({ palette: 'sand', font: 'inter' }, 'ocean')).toEqual({ palette: 'ocean', font: 'inter' });
});
