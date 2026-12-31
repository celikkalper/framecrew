// The half-size draft (output/video-draft.mp4) is only for checking. Once the video is public it is removed; the final video stays.
import { existsSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { readCalendar, videoPath } from './calendar.js';
import { channelsDir } from './channels.js';
import { finalVideo } from './finalVideo.js';

/** Returns the bytes freed. */
export function removeDrafts(root = channelsDir, now = Date.now()) {
  let freed = 0;
  for (const item of readCalendar(root, { now }).items) {
    // Recognised by its notes alone is not sure enough to remove anything.
    if (!item.video || item.status !== 'published' || item.guessed) continue;
    const dir = path.join(root, item.channel, videoPath(item.video));
    const draft = path.join(dir, 'output', 'video-draft.mp4');
    if (!existsSync(draft) || !finalVideo(dir)) continue;
    try { const { size } = statSync(draft); rmSync(draft); freed += size; } catch { /* open in a player: next time */ }
  }
  return freed;
}
