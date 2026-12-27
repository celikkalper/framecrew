/** Pictures of videos for the tiles. One video is opened at a time and let go at once: a browser keeps only a few connections to the office. */
const frames = new Map<string, Promise<string | null>>();
let last: Promise<unknown> = Promise.resolve();

function draw(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const finish = (picture: string | null) => { clearTimeout(limit); video.removeAttribute('src'); video.load(); resolve(picture); };
    const limit = setTimeout(() => finish(null), 8000);
    Object.assign(video, { crossOrigin: 'anonymous', muted: true, preload: 'auto' });
    video.onloadeddata = () => { video.currentTime = Math.min(1, video.duration / 3 || 0); };
    video.onseeked = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = Math.round((320 * video.videoHeight) / (video.videoWidth || 1)) || 180;
      try { canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height); finish(canvas.toDataURL('image/jpeg', 0.7)); } catch { finish(null); }
    };
    video.onerror = () => { if (video.hasAttribute('src')) finish(null); };
    video.src = src;
  });
}

export function videoFrame(src: string): Promise<string | null> {
  let frame = frames.get(src);
  if (!frame) {
    frame = last.then(() => draw(src));
    last = frame;
    frames.set(src, frame);
  }
  return frame;
}
