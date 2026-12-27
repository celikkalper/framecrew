import type { LookColors, Tone } from '../types';

const luminance = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index]!, 0);
const contrast = (a: string, b: string) => { const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (high! + 0.05) / (low! + 0.05); };

export const groundOf = (tone: Tone, colors: LookColors) => ({ neutral: colors.paper, accent: colors.accent, gain: colors.gain, loss: colors.loss })[tone];
/** Big writing on a colour: paper where it can be read (3:1), else whichever of ink and paper reads better. */
export const writingOn = (ground: string, { ink, paper }: LookColors) => (contrast(ground, paper) >= 3 || contrast(ground, paper) > contrast(ground, ink) ? paper : ink);
