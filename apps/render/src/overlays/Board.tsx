import React from 'react';
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import type { BoardLine, BoardOverlay, LookStyle } from '../types';
import { mix, toneOn } from './colors';
import { fontOf } from './fonts';
import { BOARD, boardSize } from './layout';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** A chalkboard let down from above on two ropes. Every line is written while it is spoken. */
export function Board({ overlay, style }: { overlay: BoardOverlay; style: LookStyle }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const size = boardSize(overlay, style, width, height);
  if (!size) return null;
  const { ink, board, chalk, accent } = style.colors;
  const px = (part: number) => part * Math.min(width, height) * size.scale;
  const away = -(size.top + size.height + px(0.05));
  const drop = interpolate(frame, [0, 16], [away, 0], { ...clamp, easing: Easing.bezier(0.2, 1.25, 0.35, 1) })
    + interpolate(frame, [overlay.durationInFrames - 10, overlay.durationInFrames], [0, away], { ...clamp, easing: Easing.in(Easing.cubic) });
  const faint = mix(board, chalk, 0.4);
  const row = (line: BoardLine, role: 'display' | 'hand', fontSize: number, key: React.Key) => {
    const { family, weight } = fontOf(style, role);
    const written = interpolate(frame, [line.at, line.at + 12], [0, 100], clamp);
    return (
      <div key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: px(BOARD.gap), fontFamily: family, fontWeight: weight, fontSize, lineHeight: BOARD.height, whiteSpace: 'nowrap', color: toneOn(board, line.tone, chalk, style.colors), clipPath: `inset(-10% ${100 - written}% -10% 0)` }}>
        <span>{line.text}</span><span>{line.value}</span>
      </div>
    );
  };
  const title = fontOf(style, 'display');
  return (
    <div style={{ position: 'absolute', left: size.left, top: size.top, width: size.width, height: size.height, transform: `translateY(${drop}px) rotate(${overlay.tilt}deg)` }}>
      {[0.16, 0.82].map((at) => <div key={at} style={{ position: 'absolute', left: `${at * 100}%`, bottom: '99%', width: px(0.0083), height: size.top + height * 0.4, background: ink }} />)}
      <div style={{ position: 'relative', boxSizing: 'border-box', width: '100%', height: '100%', background: board, border: `${px(BOARD.border)}px solid ${mix(accent, board, 0.42)}`, outline: `${px(BOARD.outline)}px solid ${ink}`, borderRadius: px(0.0093), padding: `${px(BOARD.padTop)}px ${px(BOARD.padX)}px 0`, boxShadow: `${px(0.013)}px ${px(0.0167)}px 0 ${ink}66` }}>
        {overlay.title && <div style={{ fontFamily: title.family, fontWeight: title.weight, fontSize: px(BOARD.title), lineHeight: 1.2, whiteSpace: 'nowrap', color: chalk, borderBottom: `${px(0.0046)}px dashed ${faint}`, height: px(BOARD.title * 1.2 + BOARD.rule * 0.45), boxSizing: 'border-box', marginBottom: px(BOARD.rule * 0.55) }}>{overlay.title}</div>}
        {overlay.lines.map((line, index) => row(line, 'hand', px(BOARD.line), index))}
        {overlay.total && row(overlay.total, 'display', px(BOARD.total), 'total')}
      </div>
    </div>
  );
}
