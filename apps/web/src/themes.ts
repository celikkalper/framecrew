/**
 * Whole themes from tweakcn (https://tweakcn.com, github.com/jnsahaj/tweakcn, Apache License 2.0), by their own names: colours, font, corners and shadow.
 * The same file is in FrameCrew Desktop (src/shared/themes.ts); keep the two alike. Another theme is one more entry, with the values of
 * https://tweakcn.com/r/themes/<name>.json as #rrggbb. looks.ts fits them to the office's colours and makes the text on them readable.
 */
export interface Theme {
  id: string;
  name: readonly [tr: string, en: string];
  /** The font it comes with (an id of `fonts`), and its fixed-width one. */
  font: string; mono?: string;
  /** Corners in px, and how far apart the letters stand. */
  round: number; tracking?: string;
  shadow: Readonly<Record<'day' | 'night', string>>;
  /** Ten colours each: background, foreground, card, secondary, muted, muted-foreground, accent, primary, primary-foreground, border. */
  day: string; night: string;
}

export const themes: readonly Theme[] = [
  {
    id: 'amber-minimal', name: ['Amber Minimal', 'Amber Minimal'], font: 'inter', mono: 'JetBrains Mono Variable', round: 6,
    shadow: { day: '0 4px 8px -1px hsl(0 0% 0% / 0.1), 0 1px 2px -2px hsl(0 0% 0% / 0.1)', night: '0 4px 8px -1px hsl(0 0% 0% / 0.1), 0 1px 2px -2px hsl(0 0% 0% / 0.1)' },
    day: '#ffffff #262626 #ffffff #f3f4f6 #f9fafb #6b7280 #fffbeb #f59e0b #000000 #e5e7eb',
    night: '#171717 #e5e5e5 #262626 #262626 #1f1f1f #a3a3a3 #92400e #f59e0b #000000 #404040',
  },
  {
    id: 'bubblegum', name: ['Bubblegum', 'Bubblegum'], font: 'poppins', mono: 'Fira Code Variable', round: 6.4,
    shadow: { day: '3px 3px 0 0 hsl(325.78 58.18% 56.86% / 1), 3px 1px 2px -1px hsl(325.78 58.18% 56.86% / 1)', night: '3px 3px 0 0 hsl(206.15 28.06% 27.25% / 1), 3px 1px 2px -1px hsl(206.15 28.06% 27.25% / 1)' },
    day: '#f6e6ee #5b5b5b #fdedc9 #8acfd1 #b2e1eb #7a7a7a #fbe2a7 #d04f99 #ffffff #d04f99',
    night: '#12242e #f3e3ea #1c2e38 #e4a2b1 #24272b #e4a2b1 #c67b96 #fbe2a7 #12242e #324859',
  },
  {
    id: 'caffeine', name: ['Caffeine', 'Caffeine'], font: 'system', round: 8,
    shadow: { day: '0 1px 3px 0 hsl(0 0% 0% / 0.1), 0 1px 2px -1px hsl(0 0% 0% / 0.1)', night: '0 1px 3px 0 hsl(0 0% 0% / 0.1), 0 1px 2px -1px hsl(0 0% 0% / 0.1)' },
    day: '#f9f9f9 #202020 #fcfcfc #ffdfb5 #efefef #646464 #e8e8e8 #644a40 #ffffff #d8d8d8',
    night: '#111111 #eeeeee #191919 #393028 #222222 #b4b4b4 #2a2a2a #ffe0c2 #081a1b #201e18',
  },
  {
    id: 'candyland', name: ['Candyland', 'Candyland'], font: 'poppins', mono: 'Roboto Mono Variable', round: 8,
    shadow: { day: '0 1px 3px 0 hsl(0 0% 0% / 0.1), 0 1px 2px -1px hsl(0 0% 0% / 0.1)', night: '0 1px 3px 0 hsl(0 0% 0% / 0.1), 0 1px 2px -1px hsl(0 0% 0% / 0.1)' },
    day: '#f7f9fa #333333 #ffffff #87ceeb #ddd9c4 #6e6e6e #ffff00 #ffc0cb #000000 #d4d4d4',
    night: '#1a1d23 #e5e5e5 #2f3436 #33cc33 #444444 #a3a3a3 #87ceeb #ff99cc #000000 #444444',
  },
  {
    id: 'claude', name: ['Claude', 'Claude'], font: 'system', round: 8,
    shadow: { day: '0 1px 3px 0 hsl(0 0% 0% / 0.1), 0 1px 2px -1px hsl(0 0% 0% / 0.1)', night: '0 1px 3px 0 hsl(0 0% 0% / 0.1), 0 1px 2px -1px hsl(0 0% 0% / 0.1)' },
    day: '#faf9f5 #3d3929 #faf9f5 #e9e6dc #ede9de #83827d #e9e6dc #c96442 #ffffff #dad9d4',
    night: '#262624 #c3c0b6 #262624 #faf9f5 #1b1b19 #b7b5a9 #1a1915 #d97757 #ffffff #3e3e38',
  },
  {
    id: 'cyberpunk', name: ['Cyberpunk', 'Cyberpunk'], font: 'outfit', mono: 'Fira Code Variable', round: 8,
    shadow: { day: '0 4px 8px -2px hsl(0 0% 0% / 0.1), 0 1px 2px -3px hsl(0 0% 0% / 0.1)', night: '0 4px 8px -2px hsl(0 0% 0% / 0.1), 0 1px 2px -3px hsl(0 0% 0% / 0.1)' },
    day: '#f8f9fa #0c0c1d #ffffff #f0f0ff #f0f0ff #0c0c1d #00ffcc #ff00c8 #ffffff #dfe6e9',
    night: '#0c0c1d #eceff4 #1e1e3f #1e1e3f #151530 #8085a6 #00ffcc #ff00c8 #ffffff #2e2e5e',
  },
  {
    id: 'darkmatter', name: ['Darkmatter', 'Darkmatter'], font: 'geist-mono', mono: 'JetBrains Mono Variable', round: 12,
    shadow: { day: '0 1px 4px 0 hsl(0 0% 0% / 0.05), 0 1px 2px -1px hsl(0 0% 0% / 0.05)', night: '0 1px 4px 0 hsl(0 0% 0% / 0.05), 0 1px 2px -1px hsl(0 0% 0% / 0.05)' },
    day: '#ffffff #111827 #ffffff #527575 #f3f4f6 #6b7280 #eeeeee #d87943 #ffffff #e5e7eb',
    night: '#121113 #c1c1c1 #121212 #5f8787 #222222 #888888 #333333 #e78a53 #121113 #222222',
  },
  {
    id: 'doom-64', name: ['Doom 64', 'Doom 64'], font: 'oxanium', mono: 'Source Code Pro Variable', round: 0,
    shadow: { day: '0 2px 4px 0 hsl(0 0% 0% / 0.4), 0 1px 2px -1px hsl(0 0% 0% / 0.4)', night: '0 2px 5px 0 hsl(0 0% 0% / 0.6), 0 1px 2px -1px hsl(0 0% 0% / 0.6)' },
    day: '#cccccc #1f1f1f #b0b0b0 #556b2f #b8b8b8 #4a4a4a #4682b4 #b71c1c #ffffff #505050',
    night: '#1a1a1a #e0e0e0 #2a2a2a #689f38 #252525 #a0a0a0 #64b5f6 #e53935 #ffffff #4a4a4a',
  },
  {
    id: 'elegant-luxury', name: ['Elegant Luxury', 'Elegant Luxury'], font: 'poppins', mono: 'IBM Plex Mono', round: 6,
    shadow: { day: '1px 1px 16px -2px hsl(0 63% 18% / 0.12), 1px 1px 2px -3px hsl(0 63% 18% / 0.12)', night: '1px 1px 16px -2px hsl(0 63% 18% / 0.12), 1px 1px 2px -3px hsl(0 63% 18% / 0.12)' },
    day: '#faf7f5 #1a1a1a #faf7f5 #fdf2d6 #f0ebe8 #57534e #fef3c7 #9b2c2c #ffffff #f5e8d2',
    night: '#1c1917 #f5f5f4 #292524 #92400e #1f1c1a #d6d3d1 #b45309 #b91c1c #faf7f5 #44403c',
  },
  {
    id: 'neo-brutalism', name: ['Neo Brutalism', 'Neo Brutalism'], font: 'dm-sans', mono: 'Space Mono', round: 0,
    shadow: { day: '4px 4px 0 0 hsl(0 0% 0% / 1), 4px 1px 2px -1px hsl(0 0% 0% / 1)', night: '4px 4px 0 0 hsl(0 0% 0% / 1), 4px 1px 2px -1px hsl(0 0% 0% / 1)' },
    day: '#ffffff #000000 #ffffff #ffff00 #f0f0f0 #333333 #0066ff #ff3333 #ffffff #000000',
    night: '#000000 #ffffff #333333 #ffff33 #1a1a1a #cccccc #3399ff #ff6666 #000000 #ffffff',
  },
  {
    id: 'northern-lights', name: ['Northern Lights', 'Northern Lights'], font: 'jakarta', mono: 'JetBrains Mono Variable', round: 8,
    shadow: { day: '0 1px 3px 0 hsl(0 0% 0% / 0.1), 0 1px 2px -1px hsl(0 0% 0% / 0.1)', night: '0 1px 3px 0 hsl(0 0% 0% / 0.1), 0 1px 2px -1px hsl(0 0% 0% / 0.1)' },
    day: '#f9f9fa #333333 #ffffff #6495ed #ddd9c4 #6e6e6e #66d9ef #34a85a #ffffff #d4d4d4',
    night: '#1a1d23 #e5e5e5 #2f3436 #4682b4 #444444 #a3a3a3 #6495ed #34a85a #ffffff #444444',
  },
  {
    id: 'ocean-breeze', name: ['Ocean Breeze', 'Ocean Breeze'], font: 'dm-sans', mono: 'IBM Plex Mono', round: 8,
    shadow: { day: '0 4px 8px -1px hsl(0 0% 0% / 0.1), 0 1px 2px -2px hsl(0 0% 0% / 0.1)', night: '0 4px 8px -1px hsl(0 0% 0% / 0.1), 0 1px 2px -2px hsl(0 0% 0% / 0.1)' },
    day: '#f0f8ff #374151 #ffffff #e0f2fe #f3f4f6 #6b7280 #d1fae5 #22c55e #ffffff #e5e7eb',
    night: '#0f172a #d1d5db #1e293b #2d3748 #19212e #6b7280 #374151 #34d399 #0f172a #4b5563',
  },
  {
    id: 'retro-arcade', name: ['Retro Arcade', 'Retro Arcade'], font: 'outfit', mono: 'Space Mono', round: 4,
    shadow: { day: '2px 2px 4px 0 hsl(196 83% 10% / 0.15), 2px 1px 2px -1px hsl(196 83% 10% / 0.15)', night: '2px 2px 4px 0 hsl(196 83% 10% / 0.15), 2px 1px 2px -1px hsl(196 83% 10% / 0.15)' },
    day: '#fdf6e3 #073642 #eee8d5 #2aa198 #93a1a1 #073642 #cb4b16 #d33682 #ffffff #839496',
    night: '#002b36 #93a1a1 #073642 #2aa198 #586e75 #93a1a1 #cb4b16 #d33682 #ffffff #586e75',
  },
  {
    id: 'soft-pop', name: ['Soft Pop', 'Soft Pop'], font: 'dm-sans', mono: 'Space Mono', round: 16,
    shadow: { day: '0 0 0 0 hsl(0 0% 10.2% / 0.05), 0 1px 2px -1px hsl(0 0% 10.2% / 0.05)', night: '0 0 0 0 hsl(0 0% 10.2% / 0.05), 0 1px 2px -1px hsl(0 0% 10.2% / 0.05)' },
    day: '#f7f9f3 #000000 #ffffff #14b8a6 #f0f0f0 #333333 #f59e0b #4f46e5 #ffffff #000000',
    night: '#000000 #ffffff #1a212b #2dd4bf #333333 #cccccc #fcd34d #818cf8 #000000 #545454',
  },
  {
    id: 'solar-dusk', name: ['Solar Dusk', 'Solar Dusk'], font: 'oxanium', mono: 'Fira Code Variable', round: 4.8,
    shadow: { day: '0 2px 3px 0 hsl(28 18% 25% / 0.18), 0 1px 2px -1px hsl(28 18% 25% / 0.18)', night: '0 2px 3px 0 hsl(0 0% 5% / 0.18), 0 1px 2px -1px hsl(0 0% 5% / 0.18)' },
    day: '#fdfbf7 #4a3b33 #f8f4ee #e4c090 #f1e9da #78716c #f2daba #b45309 #ffffff #e4d9bc',
    night: '#1c1917 #f5f5f4 #292524 #57534e #201d1a #a8a29e #1e4252 #f97316 #ffffff #44403c',
  },
  {
    id: 'starry-night', name: ['Starry Night', 'Starry Night'], font: 'baskerville', round: 8,
    shadow: { day: '0 1px 3px 0 hsl(0 0% 0% / 0.1), 0 1px 2px -1px hsl(0 0% 0% / 0.1)', night: '0 1px 3px 0 hsl(0 0% 0% / 0.1), 0 1px 2px -1px hsl(0 0% 0% / 0.1)' },
    day: '#f5f7fa #1a2238 #e3eaf2 #f7c873 #e5e5df #3a5ba0 #6ea3c1 #3a5ba0 #fffbe6 #b0b8c1',
    night: '#181a24 #e6eaf3 #23243a #ffe066 #1d1e2f #7a88a1 #bccdf0 #3a5ba0 #ffe066 #2d2e3e',
  },
  {
    id: 'supabase', name: ['Supabase', 'Supabase'], font: 'outfit', round: 8, tracking: '0.025em',
    shadow: { day: '0 1px 3px 0 hsl(0 0% 0% / 0.17), 0 1px 2px -1px hsl(0 0% 0% / 0.17)', night: '0 1px 3px 0 hsl(0 0% 0% / 0.17), 0 1px 2px -1px hsl(0 0% 0% / 0.17)' },
    day: '#fcfcfc #171717 #fcfcfc #fdfdfd #ededed #202020 #ededed #72e3ad #1e2723 #dfdfdf',
    night: '#121212 #e2e8f0 #171717 #242424 #1f1f1f #a2a2a2 #313131 #006239 #dde8e3 #292929',
  },
  {
    id: 'twitter', name: ['Twitter', 'Twitter'], font: 'open-sans', round: 20.8,
    shadow: { day: '0 2px 0 0 hsl(202.82 89.12% 53.14% / 0), 0 1px 2px -1px hsl(202.82 89.12% 53.14% / 0)', night: '0 2px 0 0 hsl(202.82 89.12% 53.14% / 0), 0 1px 2px -1px hsl(202.82 89.12% 53.14% / 0)' },
    day: '#ffffff #0f1419 #f7f8f8 #0f1419 #e5e5e6 #0f1419 #e3ecf6 #1e9df1 #ffffff #e1eaef',
    night: '#000000 #e7e9ea #17181c #f0f3f4 #181818 #72767a #061622 #1c9cf0 #ffffff #242628',
  },
];
