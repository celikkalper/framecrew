import React from 'react';
import { AbsoluteFill, Audio, Easing, Freeze, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Change } from './Change';
import { OverlayLayer } from './overlays/OverlayLayer';
import { sceneStarts } from './timing';
import type { CaptionStyle, EndScreen, Grade, Intro, Motion, Music, MusicPiece, Scene, ShotExtras, Transition, VideoProps } from './types';
import { packRegistry } from './packs/registry';

/** Frames a scene takes to come in. The scene before it stays underneath for the same time. */
const TRANSITION_FRAMES = 14;
/** A turned page is quicker than the other transitions. */
const PAGE_TURN_FRAMES = 8;
const isVideo = (file: string) => /\.(mp4|mov|webm|m4v)$/i.test(file);

const GRADES: Record<Grade, string> = {
  none: 'none',
  warm: 'sepia(0.25) saturate(1.1) brightness(1.02)',
  cool: 'hue-rotate(-12deg) saturate(1.05) brightness(1.02)',
  mono: 'grayscale(1) contrast(1.08)',
  contrast: 'contrast(1.15) saturate(1.12)',
  faded: 'contrast(0.92) saturate(0.82) brightness(1.04)',
};

/** Scale and shift of the picture for a given progress (0 to 1) of the scene. */
function motionStyle(motion: Motion, progress: number): React.CSSProperties {
  const slide = (from: number, to: number) => interpolate(progress, [0, 1], [from, to]);
  switch (motion) {
    case 'zoom-in': return { transform: `scale(${slide(1, 1.12)})` };
    case 'zoom-out': return { transform: `scale(${slide(1.12, 1)})` };
    case 'pan-left': return { transform: `scale(1.12) translateX(${slide(3, -3)}%)` };
    case 'pan-right': return { transform: `scale(1.12) translateX(${slide(-3, 3)}%)` };
    case 'pan-up': return { transform: `scale(1.12) translateY(${slide(3, -3)}%)` };
    case 'pan-down': return { transform: `scale(1.12) translateY(${slide(-3, 3)}%)` };
    case 'drift': return { transform: `scale(${slide(1.06, 1.14)}) translate(${slide(-2, 2)}%, ${slide(1.5, -1.5)}%)` };
    default: return { transform: 'scale(1)' };
  }
}

/** A closer framing with (x, y) in the middle, as far as the picture reaches: its edge never comes into view. */
function closer({ x, y, scale }: { x: number; y: number; scale: number }): React.CSSProperties {
  const shift = (at: number) => (0.5 - Math.min(1 - 0.5 / scale, Math.max(0.5 / scale, at / 100))) * scale * 100;
  return { transform: `translate(${shift(x)}%, ${shift(y)}%) scale(${scale})` };
}

function SingleVisual({ file, motion, durationInFrames, playbackRate = 1, holdFrom, reframe }: { file?: string; motion: Motion; durationInFrames: number; playbackRate?: number } & ShotExtras) {
  const frame = useCurrentFrame();
  const progress = Math.min(1, frame / Math.max(1, durationInFrames));
  if (!file) return <AbsoluteFill style={{ backgroundColor: '#10282f' }} />;
  const style: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover', ...motionStyle(motion, progress) };
  // After the cut to the closer framing the picture goes on moving very slowly.
  if (reframe && frame >= reframe.from) Object.assign(style, closer({ ...reframe, scale: reframe.scale + interpolate(frame, [reframe.from, Math.max(reframe.from + 1, durationInFrames)], [0, 0.05]) }));
  // The clip is stopped inside, the movement goes on outside, so nothing jumps when it stops.
  if (holdFrom && file && isVideo(file)) {
    return (
      <AbsoluteFill style={{ overflow: 'hidden', backgroundColor: '#000' }}>
        <AbsoluteFill style={style}>
          <Freeze frame={holdFrom} active={(now) => now >= holdFrom}>
            <OffthreadVideo src={staticFile(file)} muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </Freeze>
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ overflow: 'hidden', backgroundColor: '#000' }}>
      {isVideo(file)
        ? <OffthreadVideo src={staticFile(file)} muted style={style} playbackRate={playbackRate} />
        : <Img src={staticFile(file)} style={style} />}
    </AbsoluteFill>
  );
}

/** Frames a picture stays under the one that comes after it. */
const overlapBefore = (next: { transitionFrames?: number; change?: { durationInFrames: number } }) => Math.max(TRANSITION_FRAMES, next.transitionFrames ?? 0, next.change?.durationInFrames ?? 0);

/** The picture of a scene, or its shots one after another under the same narration. */
function Visual({ scene, overlap, leaving = 0, index: sceneIndex, accent }: { scene: Scene; overlap: number; leaving?: number; index: number; accent?: string }) {
  // While a ready-made transition takes the picture away it goes on moving instead of standing still.
  if (!scene.shots?.length) return <SingleVisual file={scene.visual} motion={scene.motion ?? 'zoom-in'} durationInFrames={scene.durationInFrames + leaving} playbackRate={scene.playbackRate} holdFrom={scene.holdFrom} reframe={scene.reframe} />;
  let cursor = 0;
  return (
    <AbsoluteFill style={{ overflow: 'hidden', backgroundColor: '#000' }}>
      {scene.shots.map((shot, index, shots) => {
        const from = cursor;
        cursor += shot.durationInFrames;
        const lengthOf = (at: number) => shots[at]!.durationInFrames + (at < shots.length - 1 ? overlapBefore(shots[at + 1]!) : overlap);
        const picture = (at: number) => <SingleVisual file={shots[at]!.visual} motion={shots[at]!.motion ?? scene.motion ?? 'zoom-in'} durationInFrames={lengthOf(at)} playbackRate={shots[at]!.playbackRate} holdFrom={shots[at]!.holdFrom} reframe={shots[at]!.reframe} />;
        const length = lengthOf(index);
        const before = shots[index - 1];
        return (
          <Sequence key={index} from={from} durationInFrames={length} layout="none">
            {before && shot.change
              ? <Change transition={shot.change} durationInFrames={length} before={<Sequence from={-before.durationInFrames} layout="none">{picture(index - 1)}</Sequence>}>{picture(index)}</Change>
              : <Enter transition={index === 0 ? 'cut' : shot.transition ?? 'fade'} frames={shot.transitionFrames} mirrored={(sceneIndex + index) % 2 === 0} accent={accent}>{picture(index)}</Enter>}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
}

/** The new picture comes in from the side behind a slanted edge with a thin line, like a turned page. Which side changes from one to the next. */
function PageTurn({ mirrored, accent, frames = PAGE_TURN_FRAMES, children }: { mirrored: boolean; accent: string; frames?: number; children: React.ReactNode }) {
  const frame = useCurrentFrame();
  const edge = interpolate(frame, [0, frames], [0, 112], { extrapolateRight: 'clamp', easing: frames > PAGE_TURN_FRAMES ? Easing.bezier(0.6, 0, 0.3, 1) : Easing.bezier(0.16, 1, 0.3, 1) });
  const shape = (...points: [number, number][]) => `polygon(${points.map(([x, y]) => `${mirrored ? 100 - x : x}% ${y}%`).join(', ')})`;
  if (frame >= frames) return <AbsoluteFill>{children}</AbsoluteFill>;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: shape([0, 0], [edge, 0], [edge - 12, 100], [0, 100]) }}>{children}</AbsoluteFill>
      <AbsoluteFill style={{ backgroundColor: accent, clipPath: shape([edge - 1.6, 0], [edge, 0], [edge - 12, 100], [edge - 13.6, 100]) }} />
    </AbsoluteFill>
  );
}

/** Plays a scene's picture in with its own transition; the first scene (and "cut") just appears. */
function Enter({ transition, frames = undefined, mirrored = false, accent = '#ffffff', children }: { transition: Transition; frames?: number; mirrored?: boolean; accent?: string; children: React.ReactNode }) {
  const frame = useCurrentFrame();
  if (transition === 'page-turn') return <PageTurn mirrored={mirrored} accent={accent} frames={frames}>{children}</PageTurn>;
  if (transition === 'cut') return <AbsoluteFill>{children}</AbsoluteFill>;
  const t = interpolate(frame, [0, frames ?? TRANSITION_FRAMES], [0, 1], { extrapolateRight: 'clamp' });
  const eased = 1 - (1 - t) * (1 - t);
  const style: React.CSSProperties = {};
  switch (transition) {
    case 'fade': style.opacity = eased; break;
    case 'slide-left': style.transform = `translateX(${(1 - eased) * 100}%)`; break;
    case 'slide-right': style.transform = `translateX(${-(1 - eased) * 100}%)`; break;
    case 'slide-up': style.transform = `translateY(${(1 - eased) * 100}%)`; break;
    case 'zoom-in': style.opacity = eased; style.transform = `scale(${1.25 - 0.25 * eased})`; break;
    case 'wipe-right': style.clipPath = `inset(0 ${(1 - eased) * 100}% 0 0)`; break;
    case 'blur': style.opacity = eased; style.filter = `blur(${(1 - eased) * 26}px)`; break;
    default: break;
  }
  return <AbsoluteFill style={style}>{children}</AbsoluteFill>;
}

/** Short-video captions: two or three words at a time, big and in the middle, each group popping in. */
function WordCaption({ text, duration }: { text: string; duration: number }) {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const words = text.split(/\s+/).filter(Boolean);
  const groups: string[] = [];
  for (let index = 0; index < words.length; index += 3) groups.push(words.slice(index, index + 3).join(' '));
  if (!groups.length) return null;
  // No word timings are known, so each group gets a share of the scene in proportion to its length.
  const weights = groups.map((group) => group.length + 2);
  const sum = weights.reduce((total, weight) => total + weight, 0);
  let start = 0;
  let current = 0;
  let from = 0;
  for (let index = 0; index < groups.length; index += 1) {
    const length = (weights[index] / sum) * duration;
    if (frame >= start) { current = index; from = start; }
    start += length;
  }
  const pop = interpolate(frame - from, [0, 4], [0.85, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', paddingTop: '35%' }}>
      <div style={{
        fontFamily: 'Arial Black, Arial, Helvetica, sans-serif', fontWeight: 900, fontSize: width * 0.085, lineHeight: 1.1,
        textAlign: 'center', color: '#fff', maxWidth: '86%', transform: `scale(${pop})`,
        WebkitTextStroke: `${Math.max(2, width * 0.004)}px #000`, textShadow: '0 4px 12px rgba(0,0,0,0.8)',
      }}>{groups[current]}</div>
    </AbsoluteFill>
  );
}

function Caption({ text, style: captionStyle, duration }: { text: string; style: CaptionStyle; duration: number }) {
  const { width, height } = useVideoConfig();
  if (captionStyle === 'words') return <WordCaption text={text} duration={duration} />;
  const unit = Math.min(width, height);
  const base: React.CSSProperties = { fontFamily: 'Arial, Helvetica, sans-serif', fontSize: unit * (height > width ? 0.05 : 0.046), lineHeight: 1.3, textAlign: 'center', fontWeight: 600, color: '#fff', maxWidth: '80%' };
  const place: React.CSSProperties = { justifyContent: 'flex-end', alignItems: 'center', paddingBottom: height > width ? height * 0.14 : width * 0.05 };
  const look: Record<Exclude<CaptionStyle, 'words'>, { place?: React.CSSProperties; text: React.CSSProperties }> = {
    box: { text: { padding: '0.4em 0.8em', borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)' } },
    shadow: { text: { fontWeight: 800, textShadow: '0 2px 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)' } },
    'top-box': { place: { justifyContent: 'flex-start', alignItems: 'center', paddingTop: unit * 0.07, paddingBottom: 0 }, text: { padding: '0.35em 0.9em', borderRadius: 6, backgroundColor: 'rgba(0,0,0,0.55)' } },
    bar: { place: { paddingBottom: 0 }, text: { maxWidth: '100%', width: '100%', padding: '0.5em 1em', backgroundColor: 'rgba(0,0,0,0.7)' } },
    pill: { text: { padding: '0.3em 1.1em', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.92)', color: '#111' } },
  };
  const chosen = look[captionStyle as Exclude<CaptionStyle, 'words'>] ?? look.box;
  return (
    <AbsoluteFill style={{ ...place, ...chosen.place }}>
      <div style={{ ...base, ...chosen.text }}>{text}</div>
    </AbsoluteFill>
  );
}

function BackgroundMusic({ music, total }: { music: Music; total: number }) {
  // Fades in at the start and out at the end; stays low under the narration in between.
  const volume = (frame: number) => music.volume * interpolate(
    frame,
    [0, Math.max(1, music.fadeInFrames), Math.max(2, total - music.fadeOutFrames), total],
    [0, 1, 1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  return <Audio src={staticFile(music.src)} volume={volume} loop />;
}

/** Frames the music takes to make room for the channel's intro and to come back. */
const INTRO_FADE_FRAMES = 15;
/** One piece of music in its place, silent while the channel's intro plays. */
function MusicPart({ piece, quiet }: { piece: MusicPiece; quiet?: { from: number; to: number } }) {
  const ends = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
  const { from, durationInFrames: length, fadeInFrames, fadeOutFrames } = piece;
  const volume = (frame: number) => piece.volume
    * interpolate(frame, [0, Math.max(1, fadeInFrames)], [0, 1], ends)
    * interpolate(frame, [length - Math.max(1, fadeOutFrames), length], [1, 0], ends)
    * (quiet ? Math.max(interpolate(from + frame, [quiet.from - INTRO_FADE_FRAMES, quiet.from], [1, 0], ends), interpolate(from + frame, [quiet.to, quiet.to + INTRO_FADE_FRAMES], [0, 1], ends)) : 1);
  return (
    <Sequence from={from} durationInFrames={length} name="Music" layout="none">
      <Audio src={staticFile(piece.src)} volume={volume} loop loopVolumeCurveBehavior="extend" />
    </Sequence>
  );
}

function IntroView({ intro }: { intro: Intro }) {
  return <AbsoluteFill style={{ backgroundColor: '#000' }}><OffthreadVideo src={staticFile(intro.src)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></AbsoluteFill>;
}

const TEMPLATE_FADE_FRAMES = 10;

/** Fades its children out over the last frames of the sequence it sits in, so a template never vanishes in one frame. */
function FadeOut({ children, fadeOut }: { children: React.ReactNode; fadeOut: boolean }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const opacity = fadeOut ? interpolate(frame, [durationInFrames - TEMPLATE_FADE_FRAMES, durationInFrames], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1;
  return <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>;
}

/**
 * A pack component on top of the scene. "replace" covers the picture with a solid backdrop while it plays and,
 * if it ends before the scene does (a template's own length is shorter than the narration), fades out to the picture
 * instead of cutting to black. "overlay" draws on the picture.
 */
function TemplateLayer({ scene, available }: { scene: Scene; available: number }) {
  const template = scene.template;
  if (!template) return null;
  const entry = packRegistry[template.id];
  if (!entry) {
    throw new Error(`Template "${template.id}" is not enabled. Run: npm run packs -- use ${template.id}`);
  }
  const Component = entry.component as React.ComponentType<Record<string, unknown>>;
  const left = Math.max(1, available - template.from);
  const own = template.durationInFrames ?? (template.mode === 'replace' ? entry.durationInFrames : undefined);
  const length = Math.min(left, Math.max(1, own ?? left));
  const endsEarly = length < left;
  return (
    <Sequence from={template.from} durationInFrames={length} name={`Template ${template.id}`}>
      <FadeOut fadeOut={endsEarly}>
        {template.mode === 'replace' && <AbsoluteFill style={{ backgroundColor: '#0b0b0f' }} />}
        <AbsoluteFill><Component {...(entry.defaults ?? {})} {...(template.props ?? {})} /></AbsoluteFill>
      </FadeOut>
    </Sequence>
  );
}

/**
 * Plain ground with an empty frame on the left (the next video) and a circle on the right (subscribe).
 * YouTube Studio lays its own elements over them; nothing else in the picture asks for attention.
 */
function EndScreenView({ endScreen }: { endScreen: EndScreen }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const { bg, ink, accent, accent2 } = endScreen.colors;
  const enter = interpolate(frame, [0, 18], [0, 1], { extrapolateRight: 'clamp' });
  const glide = (speed: number, phase: number) => Math.sin(frame * speed + phase);
  const glow = (colour: string, x: number, y: number, size: number): React.CSSProperties => ({ position: 'absolute', left: width * x - size / 2, top: height * y - size / 2, width: size, height: size, borderRadius: '50%', background: `radial-gradient(circle, ${colour} 0%, transparent 68%)`, opacity: 0.34 });
  const line = Math.max(3, width * 0.0022);
  return (
    <AbsoluteFill style={{ backgroundColor: bg, opacity: enter, overflow: 'hidden' }}>
      <div style={glow(accent, 0.2 + glide(0.022, 0) * 0.16, 0.85 + glide(0.017, 1) * 0.14, width * 0.8)} />
      <div style={glow(accent2, 0.85 + glide(0.019, 2) * 0.14, 0.15 + glide(0.024, 3) * 0.16, width * 0.7)} />
      {endScreen.text && <div style={{ position: 'absolute', left: width * 0.07, right: width * 0.07, top: height * 0.09, fontFamily: 'Arial, Helvetica, sans-serif', fontWeight: 700, fontSize: height * 0.058, lineHeight: 1.2, color: ink }}>{endScreen.text}</div>}
      <div style={{ position: 'absolute', left: width * 0.07, top: height * 0.3, width: width * 0.5, height: width * 0.5 * 9 / 16, border: `${line}px solid ${ink}`, borderRadius: height * 0.018, opacity: 0.55, boxSizing: 'border-box' }} />
      <div style={{ position: 'absolute', left: width * 0.69, top: height * 0.38, width: height * 0.34, height: height * 0.34, border: `${line}px solid ${ink}`, borderRadius: '50%', opacity: 0.55, boxSizing: 'border-box' }} />
    </AbsoluteFill>
  );
}

export function ChannelVideo({ scenes, music, captions, captionStyle = 'box', grade = 'none', endScreen, style, intro }: VideoProps) {
  const starts = sceneStarts(scenes, intro);
  const spoken = starts.at(-1)!;
  const total = spoken + (endScreen?.durationInFrames ?? 0);
  const introFrom = intro ? starts[intro.after]! + scenes[intro.after]!.durationInFrames : 0;
  const quiet = intro ? { from: introFrom, to: introFrom + intro.durationInFrames } : undefined;
  // One piece without an intro is played as it always was.
  const pieces: MusicPiece[] = Array.isArray(music) ? music : music && intro ? [{ ...music, from: 0, durationInFrames: total }] : [];
  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      <AbsoluteFill style={{ filter: GRADES[grade] ?? 'none' }}>
        {scenes.map((scene, index) => {
          const from = starts[index]!;
          // The scene stays a little longer under the next one so slides and wipes have something to cover.
          const overlapOf = (at: number) => (at < scenes.length - 1 ? overlapBefore(scenes[at + 1]!) : endScreen ? TRANSITION_FRAMES : 0);
          const overlap = overlapOf(index);
          const content = (at: number) => (
            <>
              <Visual scene={scenes[at]!} overlap={overlapOf(at)} leaving={scenes[at + 1]?.change?.durationInFrames} index={at} accent={style?.colors.accent} />
              <TemplateLayer scene={scenes[at]!} available={scenes[at]!.durationInFrames + overlapOf(at)} />
            </>
          );
          const before = scenes[index - 1];
          return (
            <Sequence key={scene.id} from={from} durationInFrames={scene.durationInFrames + overlap} name={`Scene ${scene.id}`} layout="none">
              <AbsoluteFill>
                {before && scene.change
                  ? <Change transition={scene.change} durationInFrames={scene.durationInFrames + overlap} before={<Sequence from={-before.durationInFrames} layout="none">{content(index - 1)}</Sequence>}>{content(index)}</Change>
                  : <Enter transition={scene.transition ?? (index === 0 ? 'cut' : 'fade')} frames={scene.transitionFrames} mirrored={index % 2 === 0} accent={style?.colors.accent}>{content(index)}</Enter>}
              </AbsoluteFill>
            </Sequence>
          );
        })}
      </AbsoluteFill>
      {style && scenes.some((scene) => scene.overlays) && <OverlayLayer scenes={scenes} starts={starts} style={style} captions={captions} captionStyle={captionStyle} />}
      {scenes.map((scene, index) => {
        const from = starts[index]!;
        return (
          <Sequence key={`sound-${scene.id}`} from={from} durationInFrames={scene.durationInFrames} name={`Sound ${scene.id}`}>
            {scene.audio && <Audio src={staticFile(scene.audio)} />}
            {scene.sfx?.map((effect, effectIndex) => (
              <Sequence key={effectIndex} from={effect.from} name={`SFX ${effectIndex + 1}`}>
                <Audio src={staticFile(effect.src)} volume={effect.volume} />
              </Sequence>
            ))}
            {captions && scene.text && <Caption text={scene.text} style={captionStyle} duration={scene.durationInFrames} />}
          </Sequence>
        );
      })}
      {intro && <Sequence from={introFrom} durationInFrames={intro.durationInFrames} name="Intro"><IntroView intro={intro} /></Sequence>}
      {endScreen && <Sequence from={spoken} durationInFrames={endScreen.durationInFrames} name="End screen"><EndScreenView endScreen={endScreen} /></Sequence>}
      {music && !Array.isArray(music) && !intro && <BackgroundMusic music={music} total={total} />}
      {pieces.map((piece, index) => <MusicPart key={index} piece={piece} quiet={quiet} />)}
    </AbsoluteFill>
  );
}
