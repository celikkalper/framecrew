import '@fontsource-variable/onest/wght.css';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import { AnimatedCounter, AnimatedText, GradientTransition, TypeWriter } from 'remotion-bits';

// The parts of remotion-bits as scenes: the examples of that pack have their words fixed inside, these take them as props.
// Only bundled after `npm run packs -- use bits/<id> --install`.

interface Look { color?: string; background?: string; size?: number; font?: string }

/** Everything is measured in hundredths of the shorter side, so that it fits landscape and vertical videos. */
function Frame({ color = '#ffffff', background = 'transparent', size = 9, font = '"Onest Variable", Arial, sans-serif', children }: Look & { children: React.ReactNode }) {
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background, alignItems: 'center', justifyContent: 'center', padding: '8%' }}>
      <div style={{ color, fontFamily: font, fontSize: (Math.min(width, height) * size) / 100, fontWeight: 800, lineHeight: 1.15, textAlign: 'center' }}>{children}</div>
    </AbsoluteFill>
  );
}

export interface TextProps extends Look { text: string; split?: 'word' | 'character' | 'none' }
export function Text({ text, split = 'word', ...look }: TextProps) {
  return <Frame {...look}><AnimatedText transition={{ split, splitStagger: split === 'character' ? 1 : 3, opacity: [0, 1], y: [30, 0], blur: [8, 0], duration: 18, easing: 'easeOutCubic' }}>{text}</AnimatedText></Frame>;
}

export interface CounterProps extends Look { from?: number; to: number; prefix?: string; suffix?: string; decimals?: number; label?: string }
export function Counter({ from = 0, to, prefix = '', suffix = '', decimals = 0, label, ...look }: CounterProps) {
  const { fps } = useVideoConfig();
  return (
    <Frame size={16} {...look}>
      <AnimatedCounter transition={{ values: [from, to], duration: Math.round(fps * 1.5), easing: 'easeOutCubic' }} prefix={prefix} postfix={suffix} toFixed={decimals} />
      {label ? <div style={{ fontSize: '0.35em', fontWeight: 600, marginTop: '0.4em' }}>{label}</div> : null}
    </Frame>
  );
}

export interface TypewriterProps extends Look { text: string; speed?: number }
export function Typewriter({ text, speed = 2, ...look }: TypewriterProps) {
  return <Frame {...look}><TypeWriter text={text} typeSpeed={speed} /></Frame>;
}

export interface GradientProps { gradients: string[] }
/** A ground that moves from one CSS gradient to the next over the whole scene. */
export function Gradient({ gradients }: GradientProps) {
  const { durationInFrames } = useVideoConfig();
  return <AbsoluteFill><GradientTransition gradient={gradients} duration={durationInFrames} style={{ width: '100%', height: '100%' }} /></AbsoluteFill>;
}
