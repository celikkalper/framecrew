import { expect, test } from 'vitest';
import { mediaPart, type MediaKind } from './media';

test('a file is named after what it is for', () => {
  const part = (file: string, kind: MediaKind) => mediaPart({ file: `bread/videos/stale/${file}`, kind, at: 0 });
  expect([part('assets/01.png', 'image'), part('audio/01.mp3', 'sound'), part('sound/music.mp3', 'sound'), part('covers/cover-1.png', 'image'), part('output/video-draft.mp4', 'video'), part('output/Why bread goes stale.mp4', 'video'), part('look.png', 'image')])
    .toEqual(['visual', 'voice', 'effects', 'cover', 'draft', 'finished', 'other']);
});
