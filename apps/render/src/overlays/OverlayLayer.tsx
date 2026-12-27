import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import type { CaptionStyle, LookStyle, Scene } from '../types';
import { Board } from './Board';
import { Counter } from './Counter';
import { useFonts } from './fonts';
import { wordsOf } from './layout';
import { SourceStrip } from './SourceStrip';
import { Sticker } from './Sticker';

/** The writing of all scenes. It lies over the colour filter, so its colours stay as the channel chose them, and under the captions. */
export function OverlayLayer({ scenes, style, captions, captionStyle }: { scenes: Scene[]; style: LookStyle; captions: boolean; captionStyle: CaptionStyle }) {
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
            {overlay.type === 'sticker' ? <Sticker overlay={overlay} style={style} />
              : overlay.type === 'board' ? <Board overlay={overlay} style={style} />
                : overlay.type === 'counter' ? <Counter overlay={overlay} style={style} />
                  : <SourceStrip overlay={overlay} style={style} caption={captions ? scene.text : undefined} captionStyle={captionStyle} />}
          </Sequence>
        ));
      })}
    </AbsoluteFill>
  );
}
