export interface Glimpse { picture: string | null; seconds: number | null }

/** Picture and length of a video, length of a sound. One file is opened at a time and let go at once: a browser keeps only a few connections to the office. */
const glimpses = new Map<string, Promise<Glimpse>>();
let last: Promise<unknown> = Promise.resolve();

const lengthOf = (media: HTMLMediaElement) => (Number.isFinite(media.duration) && media.duration > 0 ? media.duration : null);

function draw(src: string): Promise<Glimpse> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const finish = (picture: string | null) => { clearTimeout(limit); const seconds = lengthOf(video); video.removeAttribute('src'); video.load(); resolve({ picture, seconds }); };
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

function listen(src: string): Promise<Glimpse> {
  return new Promise((resolve) => {
    const sound = document.createElement('audio');
    const finish = () => { clearTimeout(limit); sound.onerror = null; const seconds = lengthOf(sound); sound.removeAttribute('src'); sound.load(); resolve({ picture: null, seconds }); };
    const limit = setTimeout(finish, 8000);
    sound.preload = 'metadata';
    sound.onloadedmetadata = finish;
    sound.onerror = finish;
    sound.src = src;
  });
}

export function glimpseOf(src: string, kind: 'video' | 'sound'): Promise<Glimpse> {
  let glimpse = glimpses.get(src);
  if (!glimpse) {
    glimpse = last.then(() => (kind === 'video' ? draw(src) : listen(src)));
    last = glimpse;
    glimpses.set(src, glimpse);
  }
  return glimpse;
}
