import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import type { LookStyle, Scene } from '../types';
import { useFonts } from './fonts';
import { wordsOf } from './layout';
import { Sticker } from './Sticker';

/** The writing of all scenes. It lies over the colour filter, so its colours stay as the channel chose them, and under the captions. */
export function OverlayLayer({ scenes, style }: { scenes: Scene[]; style: LookStyle }) {
  const ready = useFonts(style, wordsOf(scenes));
  if (!ready) return null;
  let start = 0;
  return (
    <AbsoluteFill>
      {scenes.flatMap((scene) => {
        const from = start;
        start += scene.durationInFrames;
        return (scene.overlays ?? []).map((overlay, index) => (
          <Sequence key={`${scene.id}-${index}`} from={from + overlay.from} durationInFrames={overlay.durationInFrames} name={`Overlay ${scene.id} ${overlay.type}`}>
            <Sticker overlay={overlay} style={style} />
          </Sequence>
        ));
      })}
    </AbsoluteFill>
  );
}
