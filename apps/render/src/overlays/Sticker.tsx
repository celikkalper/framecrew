import React from 'react';
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import type { LookStyle, StickerOverlay } from '../types';
import { groundOf, writingOn } from './colors';
import { fontOf } from './fonts';
import { STICKER, stickerSize } from './layout';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const spring = Easing.bezier(0.34, 1.56, 0.64, 1);

/** One number or a few words on a label: springs in, sways a little, shrinks away. */
export function Sticker({ overlay, style }: { overlay: StickerOverlay; style: LookStyle }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const size = stickerSize(overlay, style, width, height);
  if (!size) return null;
  const unit = Math.min(width, height);
  const { ink } = style.colors;
  const ground = groundOf(overlay.tone, style.colors);
  const writing = writingOn(ground, style.colors);
  const scale = interpolate(frame, [0, 11], [0.2, 1], { ...clamp, easing: spring }) * interpolate(frame, [overlay.durationInFrames - 6, overlay.durationInFrames], [1, 0], clamp);
  const line = (role: 'display' | 'hand', fontSize: number, lineHeight: number): React.CSSProperties => {
    const { family, weight } = fontOf(style, role);
    return { fontFamily: family, fontWeight: weight, fontSize, lineHeight, color: writing, whiteSpace: 'nowrap' };
  };
  return (
    <div style={{ position: 'absolute', left: `${overlay.x}%`, top: `${overlay.y}%`, width: 0, height: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{
        flexShrink: 0, boxSizing: 'border-box', width: size.width, textAlign: 'center', opacity: interpolate(frame, [0, 3], [0, 1], clamp),
        transform: `rotate(${overlay.tilt + Math.sin(frame / 22) * 0.7}deg) scale(${scale})`,
        padding: `${STICKER.padTop * unit}px 0 ${STICKER.padBottom * unit}px`, background: ground,
        border: `${STICKER.border * unit}px solid ${ink}`, borderRadius: unit * 0.028, boxShadow: `${STICKER.shadow * unit}px ${STICKER.shadow * unit * 1.1}px 0 ${ink}`,
      }}>
        <div style={line('display', size.text, 1)}>{overlay.text}</div>
        {overlay.sub && <div style={{ ...line('hand', size.sub, 1.1), marginTop: STICKER.gap * unit }}>{overlay.sub}</div>}
      </div>
    </div>
  );
}
