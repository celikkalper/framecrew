import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { projectRoot } from './config.js';
import { socialFolders, videoFolders } from './videoFolders.js';

export const channelsDir = path.join(projectRoot, 'workspace', 'channels');
const readText = (file) => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')) ?? {}; } catch { return {}; } };
const words = (slug) => slug.replace(/[-_]+/g, ' ').trim().replace(/^\p{L}/u, (letter) => letter.toUpperCase());
const folders = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((entry) => entry.name) : []);

/** The name on YouTube, else the one in profile.md ("Channel name: ..." / "Kanal adı: ..."), else the folder's name. */
export function channelName(dir) {
  const { title } = readJson(path.join(dir, 'youtube.json'));
  if (typeof title === 'string' && title.trim()) return title.trim().slice(0, 80);
  const line = readText(path.join(dir, 'profile.md')).match(/^[\s>*#|-]*(?:kanal ad[ıi]|channel name)[\s*|]*[:|][\s*|]*([^|\n]+)/imu);
  return (line?.[1].replace(/[*`_]+/g, '').replace(/\s*\([^)]*\d{4}-\d{2}-\d{2}[^)]*\)\s*$/, '')
    // A note in brackets that was cut at a table line or the end is no part of the name.
    .replace(/\s*\([^)]*$/, '').trim() || words(path.basename(dir))).slice(0, 80);
}

function video({ dir, name, kind }) {
  const { title } = readJson(path.join(dir, 'publish.json'));
  const has = (name) => existsSync(path.join(dir, name));
  const status = has('upload.json') || has('marked.json') || has('posted.json') ? 'uploaded' : has('publish.json') ? 'ready' : has('script.md') ? 'production' : 'idea';
  return { slug: name, title: typeof title === 'string' && title ? title.slice(0, 120) : words(path.basename(dir)), status, kind, changedAt: Math.round(statSync(dir).mtimeMs) };
}

/** Where a channel may publish; the screen has a logo for each. */
const platformNames = {
  youtube: /youtube/i, instagram: /instagram/i, tiktok: /tik ?tok/i, facebook: /facebook/i, x: /\bX\b|twitter/, threads: /\bthreads\b/i, linkedin: /linked ?in/i, pinterest: /pinterest/i, snapchat: /snapchat/i,
  twitch: /twitch/i, kick: /\bkick\b/i, reddit: /reddit/i, telegram: /telegram/i, whatsapp: /whats ?app/i, discord: /discord/i, bluesky: /blue ?sky/i, spotify: /spotify/i,
};
/** The ones profile.md names under "Platforms". What stands in brackets is a remark, often about later plans. */
function namedPlatforms(dir) {
  const line = readText(path.join(dir, 'profile.md')).match(/^[\s>*#|-]*(?:platforms?|platform(?:lar)?)[\s*|]*[:|]([^\n]+)/imu)?.[1].replace(/\([^)]*\)?/g, '') ?? '';
  return new Set(Object.keys(platformNames).filter((id) => platformNames[id].test(line)));
}

/** Where the name of the connected account stands. */
const accountFiles = { instagram: path.join('instagram', 'account.json'), tiktok: 'tiktok.json' };
/** The Instagram or TikTok profile of a channel, or null when it has none yet. */
function socialProfile(social, dir, videos, named) {
  const profile = existsSync(path.join(dir, social, 'profile.md'));
  const { username } = readJson(path.join(dir, accountFiles[social]));
  const posts = videos.filter((item) => item.kind === social).length;
  // One that is being set up on its own has only its name so far.
  if (!profile && !username && !posts && !(named.has(social) && !named.has('youtube'))) return null;
  return { username: typeof username === 'string' ? username.slice(0, 60) : null, posts };
}

/** Every channel folder of this office, for the screen. */
export function listChannels(root = channelsDir) {
  return folders(root).map((slug) => {
    const dir = path.join(root, slug);
    const all = videoFolders(dir).map(video).sort((a, b) => b.changedAt - a.changedAt);
    const videos = all.filter((item) => !socialFolders.includes(item.kind));
    const named = namedPlatforms(dir);
    const [instagram, tiktok] = socialFolders.map((social) => socialProfile(social, dir, all, named));
    const connected = existsSync(path.join(dir, 'youtube.json'));
    // A profile that lives on Instagram or TikTok alone has no YouTube side.
    const youtube = connected || videos.length > 0 || (named.size ? named.has('youtube') : !instagram && !tiktok);
    const has = { youtube, instagram: instagram !== null, tiktok: tiktok !== null };
    return {
      slug, name: channelName(dir),
      logo: existsSync(path.join(dir, 'brand', 'logo.png')) ? `${slug}/brand/logo.png` : null,
      connected, videoCount: videos.length, instagram, tiktok, youtube,
      platforms: Object.keys(platformNames).filter((id) => has[id] || named.has(id)),
      videos: videos.slice(0, 6).map(({ changedAt: _changedAt, kind: _kind, ...rest }) => rest),
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
}
