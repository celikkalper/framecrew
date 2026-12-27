import React from 'react';
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import type { CounterOverlay, LookStyle } from '../types';
import { groundOf, mix, toneOn } from './colors';
import { fontOf } from './fonts';
import { COUNTER, counterSize, formatNumber } from './layout';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** How far something has come: a label, the number out of its goal, and a bar that fills. */
export function Counter({ overlay, style }: { overlay: CounterOverlay; style: LookStyle }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const size = counterSize(overlay, style, width, height);
  if (!size) return null;
  const px = (part: number) => part * Math.min(width, height);
  const { ink, paper } = style.colors;
  const running = Math.min(60, Math.max(12, Math.abs(overlay.end - overlay.start) * 5));
  const value = interpolate(frame, [12, 12 + running], [overlay.start, overlay.end], clamp);
  const slide = interpolate(frame, [0, 12], [-1, 0], { ...clamp, easing: Easing.bezier(0.16, 1, 0.3, 1) }) - interpolate(frame, [overlay.durationInFrames - 8, overlay.durationInFrames], [0, 1], clamp);
  const display = fontOf(style, 'display');
  const hand = fontOf(style, 'hand');
  return (
    <div style={{ position: 'absolute', left: size.left, top: size.top, width: size.width, height: size.height, boxSizing: 'border-box', transform: `translateY(${slide * (size.top + size.height + px(0.03))}px)`, background: paper, border: `${px(COUNTER.border)}px solid ${ink}`, borderRadius: px(0.024), boxShadow: `${px(COUNTER.shadow)}px ${px(COUNTER.shadow * 1.1)}px 0 ${ink}`, padding: `${px(COUNTER.padY)}px ${px(COUNTER.padX)}px` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', height: px(COUNTER.number), whiteSpace: 'nowrap', color: ink }}>
        <span style={{ fontFamily: hand.family, fontWeight: hand.weight, fontSize: size.label, lineHeight: 1 }}>{overlay.label}</span>
        <span style={{ fontFamily: display.family, fontWeight: display.weight, fontSize: px(COUNTER.number), lineHeight: 1, color: toneOn(paper, overlay.tone, ink, style.colors) }}>
          {formatNumber(value, overlay)}<span style={{ color: ink, fontSize: px(COUNTER.goal), whiteSpace: 'pre' }}>{` / ${formatNumber(overlay.goal, overlay)}`}</span>
        </span>
      </div>
      <div style={{ marginTop: px(COUNTER.gap), height: px(COUNTER.bar), boxSizing: 'border-box', border: `${px(0.0046)}px solid ${ink}`, borderRadius: px(COUNTER.bar), overflow: 'hidden', background: mix(paper, ink, 0.1) }}>
        <div style={{ height: '100%', width: `${Math.min(100, (value / overlay.goal) * 100)}%`, background: overlay.tone === 'neutral' ? ink : groundOf(overlay.tone, style.colors) }} />
      </div>
    </div>
  );
}
