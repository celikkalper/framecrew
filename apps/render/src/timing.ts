import type { Intro, Scene } from './types';

/** The first frame of every scene and the end of the last one, with the channel's intro in between. The same as sceneStarts in ../shots.mjs. */
export function sceneStarts(scenes: Scene[], intro?: Intro): number[] {
  let at = 0;
  return [...scenes.map((scene, index) => { const from = at; at += scene.durationInFrames + (intro?.after === index ? intro.durationInFrames : 0); return from; }), at];
}
