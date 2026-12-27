// The caption file beside the video: the lines of the voice's own .srt where there is one, else one line per scene.

/** [{ start, end, text }] in seconds. scenes: [{ text, durationInFrames }], cues: per scene the lines of its .srt or null, starts: from sceneStarts. */
export function captionLines({ scenes, cues, starts, fps }) {
  return scenes.flatMap((scene, index) => {
    const start = starts[index] / fps;
    const end = start + scene.durationInFrames / fps;
    if (!cues[index]) return scene.text ? [{ start, end, text: scene.text }] : [];
    return cues[index].map((cue) => ({ start: start + cue.start, end: Math.min(end, start + cue.end), text: cue.text })).filter((line) => line.end > line.start);
  });
}

const stamp = (seconds) => {
  const ms = Math.round(seconds * 1000);
  const pad = (value, length = 2) => String(value).padStart(length, '0');
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
};
export const writeSrt = (lines) => lines.map(({ start, end, text }, index) => `${index + 1}\n${stamp(start)} --> ${stamp(end)}\n${text}\n`).join('\n');
