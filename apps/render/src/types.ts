export type Motion = 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'pan-up' | 'pan-down' | 'drift' | 'still';
export type Transition = 'fade' | 'slide-left' | 'slide-right' | 'slide-up' | 'zoom-in' | 'wipe-right' | 'blur' | 'cut' | 'page-turn';
/** One of the ready-made transitions ("gl/LensPush", "remotion/zoom-blur"; the list is in ../transitions.mjs). */
export interface LibraryTransition {
  name: string;
  durationInFrames: number;
  params?: Record<string, unknown>;
  /** Pictures a few of them need, by name, in the public folder. */
  textures?: Record<string, string>;
}
export type CaptionStyle = 'box' | 'shadow' | 'top-box' | 'bar' | 'pill' | 'words';
export type Grade = 'none' | 'warm' | 'cool' | 'mono' | 'contrast' | 'faded';

/** A ready-made scene component from a template pack (see scripts/packs.mjs), e.g. a chapter card or a chart. */
export interface SceneTemplate {
  /** "<pack>/<component>", e.g. "rendercomp/chapter-title" */
  id: string;
  props?: Record<string, unknown>;
  /** "replace" hides the scene's visual (title cards, charts); "overlay" draws it on top (lower thirds). */
  mode: 'replace' | 'overlay';
  /** Frames after the scene starts, and how long it shows (default: the whole scene). */
  from: number;
  durationInFrames?: number;
}

/** The channel's own look (look.json), as far as it is drawn: sent along only when something uses it. */
export type Tone = 'neutral' | 'accent' | 'gain' | 'loss';
export type FontRole = 'display' | 'hand';
export type LookColors = Record<'ink' | 'paper' | 'ground' | 'accent' | 'loss' | 'gain' | 'board' | 'chalk', string>;
export interface LookStyle {
  colors: LookColors;
  fonts: Partial<Record<FontRole, { family: string; src: string }>>;
}

/** Something over the picture of a scene. x and y are the middle of the piece in per cent of the screen, from counts from the start of the scene. */
interface OverlayTime { from: number; durationInFrames: number }
export interface StickerOverlay extends OverlayTime {
  type: 'sticker';
  text: string;
  sub?: string;
  tone: Tone;
  x: number;
  y: number;
  /** Degrees; worked out from the scene, so it is the same in every render. */
  tilt: number;
}
/** at: frames after the board appears. */
export interface BoardLine { text: string; value?: string; tone: Tone; at: number }
export interface BoardOverlay extends OverlayTime { type: 'board'; title?: string; lines: BoardLine[]; total?: BoardLine; x: number; y?: number; tilt: number }
export interface CounterOverlay extends OverlayTime { type: 'counter'; label: string; tone: Tone; start: number; end: number; goal: number; x?: number; y?: number }
export interface SourceOverlay extends OverlayTime { type: 'source'; text: string }
export type Overlay = StickerOverlay | BoardOverlay | CounterOverlay | SourceOverlay;
/** Where an overlay lies on the screen in pixels, measured before the first frame. */
export interface OverlayBox { scene: string; index: number; left: number; top: number; right: number; bottom: number }

/** How a shot goes on: a clip may stand on its last picture, and the same picture may be shown closer from a moment on. Frames count from the start of the shot. */
export interface ShotExtras {
  holdFrom?: number;
  reframe?: { from: number; x: number; y: number; scale: number };
}

/** One of several pictures or clips under the narration of a scene. */
export interface SceneShot extends ShotExtras {
  visual: string;
  durationInFrames: number;
  motion?: Motion;
  transition?: Transition;
  /** How long it takes; without it as long as always. */
  transitionFrames?: number;
  /** A ready-made transition in place of `transition`. */
  change?: LibraryTransition;
  /** Below 1 a clip plays a little slower so that it lasts; it is never looped or reversed. */
  playbackRate?: number;
}

/** The quiet last seconds on which YouTube Studio puts the next video and the subscribe button. */
export interface EndScreen {
  durationInFrames: number;
  text?: string;
  colors: { bg: string; ink: string; accent: string; accent2: string };
}

export interface Scene extends ShotExtras {
  id: string;
  /** Path under public/: an image or a video */
  visual?: string;
  /** Several visuals in a row (then `visual` is not used). */
  shots?: SceneShot[];
  playbackRate?: number;
  audio?: string;
  text?: string;
  durationInFrames: number;
  /** How the visual moves and how this scene comes in. Always set by render.mjs. */
  motion?: Motion;
  transition?: Transition;
  /** How long it takes; without it as long as always. */
  transitionFrames?: number;
  /** A ready-made transition in place of `transition`. */
  change?: LibraryTransition;
  template?: SceneTemplate;
  overlays?: Overlay[];
  /** Sound effects in this scene: from = frames after the scene starts. */
  sfx?: { src: string; from: number; volume: number }[];
}

export interface Music {
  src: string;
  /** 0–1, under the voice. */
  volume: number;
  fadeInFrames: number;
  fadeOutFrames: number;
}

/** One of several pieces of music, with its place in the video. */
export interface MusicPiece extends Music { from: number; durationInFrames: number }
/** The channel's own opening. It plays whole and with its own sound after the scene with this index. */
export interface Intro { src: string; after: number; durationInFrames: number }

export interface VideoProps {
  scenes: Scene[];
  intro?: Intro;
  music?: Music | MusicPiece[];
  captions: boolean;
  captionStyle?: CaptionStyle;
  endScreen?: EndScreen;
  grade?: Grade;
  style?: LookStyle;
  /** Added by the composition itself, for the check in render.mjs. */
  overlayBoxes?: OverlayBox[];
  [key: string]: unknown;
}
