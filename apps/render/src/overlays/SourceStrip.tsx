import React from 'react';
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import type { CaptionStyle, LookStyle, SourceOverlay } from '../types';
import { fontOf } from './fonts';
import { SOURCE, sourceSize } from './layout';

/** Where a number comes from: small and calm at the very bottom. */
export function SourceStrip({ overlay, style, caption, captionStyle }: { overlay: SourceOverlay; style: LookStyle; caption?: string; captionStyle: CaptionStyle }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const size = sourceSize(overlay, style, width, height, caption, captionStyle);
  if (!size) return null;
  const unit = Math.min(width, height);
  const { family, weight } = fontOf(style, 'hand');
  const opacity = interpolate(frame, [0, 10, Math.max(11, overlay.durationInFrames - 6), Math.max(12, overlay.durationInFrames)], [0, 0.94, 0.94, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div style={{ position: 'absolute', left: size.left, bottom: size.bottom, height: size.height, boxSizing: 'border-box', padding: `${SOURCE.padY * unit}px ${SOURCE.padX * unit}px`, borderRadius: unit * 0.0074, background: style.colors.ink, color: style.colors.paper, fontFamily: family, fontWeight: weight, fontSize: size.text, lineHeight: 1.25, whiteSpace: 'nowrap', opacity }}>{overlay.text}</div>
  );
}
