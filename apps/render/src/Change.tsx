import React from 'react';
import { glTransition } from '@gl-transitions/remotion';
import { linearTiming, TransitionSeries, type TransitionPresentation } from '@remotion/transitions';
import { blurSlide } from '@remotion/transitions/blur-slide';
import { bookFlip } from '@remotion/transitions/book-flip';
import { clockWipe } from '@remotion/transitions/clock-wipe';
import { crossZoom } from '@remotion/transitions/cross-zoom';
import { crosswarp } from '@remotion/transitions/crosswarp';
import { cube } from '@remotion/transitions/cube';
import { dissolve } from '@remotion/transitions/dissolve';
import { dreamyZoom } from '@remotion/transitions/dreamy-zoom';
import { filmBurn } from '@remotion/transitions/film-burn';
import { flip } from '@remotion/transitions/flip';
import { iris } from '@remotion/transitions/iris';
import { linearBlur } from '@remotion/transitions/linear-blur';
import { pushCut } from '@remotion/transitions/push-cut';
import { ripple } from '@remotion/transitions/ripple';
import { slide } from '@remotion/transitions/slide';
import { swap } from '@remotion/transitions/swap';
import { wipe } from '@remotion/transitions/wipe';
import { zoomBlur } from '@remotion/transitions/zoom-blur';
import { zoomInOut } from '@remotion/transitions/zoom-in-out';
import { AbsoluteFill, Easing, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { LibraryTransition } from './types';

/** Remotion's own transitions. The names are listed in ../transitions.mjs too, a test compares both. */
const REMOTION: Record<string, (props: never) => TransitionPresentation<never>> = {
  'blur-slide': blurSlide, 'book-flip': bookFlip, 'clock-wipe': clockWipe, 'cross-zoom': crossZoom, crosswarp, cube, dissolve, 'dreamy-zoom': dreamyZoom, 'film-burn': filmBurn,
  flip, iris, 'linear-blur': linearBlur, 'push-cut': pushCut, ripple, slide, swap, wipe, 'zoom-blur': zoomBlur, 'zoom-in-out': zoomInOut,
} as never;
/** These move at an even speed by themselves; the others shape their speed in the shader. */
const EVEN = new Set(['blur-slide', 'book-flip', 'clock-wipe', 'cube', 'flip', 'iris', 'slide', 'swap', 'wipe']);

function presentationOf({ name, params, textures }: LibraryTransition, size: { width: number; height: number }): TransitionPresentation<never> {
  const [library, id] = name.split('/') as [string, string];
  if (library === 'gl') return glTransition({ name: id, params, ...(textures ? { textures: Object.fromEntries(Object.entries(textures).map(([key, file]) => [key, staticFile(file)])) } : {}) } as never) as never;
  const make = REMOTION[id];
  if (library !== 'remotion' || !make) throw new Error(`There is no transition "${name}".`);
  return make({ ...size, ...params } as never);
}

/**
 * A transition that needs both pictures at once. `before` is the picture that leaves, going on from where it was;
 * `children` is the new one, which stays for the whole length.
 */
export function Change({ transition, before, durationInFrames, children }: { transition: LibraryTransition; before: React.ReactNode; durationInFrames: number; children: React.ReactNode }) {
  const { width, height } = useVideoConfig();
  const frame = useCurrentFrame();
  const { durationInFrames: frames, name } = transition;
  const easing = EVEN.has(name.split('/')[1]!) ? Easing.bezier(0.65, 0, 0.35, 1) : undefined;
  // Once it is over the new picture stands by itself. Left inside, it goes on being drawn through a WebGL canvas for the rest of the
  // shot, and a busy computer lost single frames of that: black flashes seconds after the transition (2026-12-29, 150 in one video).
  if (frame >= frames) return <AbsoluteFill>{children}</AbsoluteFill>;
  return (
    // The old picture still lies underneath: without a ground it would show through where a transition leaves the frame empty.
    <AbsoluteFill style={{ background: '#000' }}>
      <TransitionSeries layout="none">
        <TransitionSeries.Sequence durationInFrames={frames}>{before}</TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={presentationOf(transition, { width, height })} timing={linearTiming({ durationInFrames: frames, easing })} />
        <TransitionSeries.Sequence durationInFrames={Math.max(frames, durationInFrames)}>{children}</TransitionSeries.Sequence>
      </TransitionSeries>
    </AbsoluteFill>
  );
}
