export type MediaKind = 'image' | 'sound' | 'video';
/** A file the agents made; `file` is relative to the channels folder. */
export interface MediaItem { file: string; kind: MediaKind; at: number }

export type MediaPart = 'draft' | 'finished' | 'cover' | 'voice' | 'effects' | 'brand' | 'visual' | 'other';

/** What a file is for, by the folder it lies in (see "Channel folder" in CLAUDE.md). */
export function mediaPart({ file, kind }: MediaItem): MediaPart {
  const [folder, name] = file.split('/').slice(-2);
  switch (folder) {
    case 'output': return kind === 'video' && name!.startsWith('video-draft') ? 'draft' : 'finished';
    case 'covers': return 'cover';
    case 'audio': return 'voice';
    case 'sound': return 'effects';
    case 'assets': return 'visual';
    case 'brand': case 'previews': return 'brand';
    default: return 'other';
  }
}
