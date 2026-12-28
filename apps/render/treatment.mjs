// The look of one video: how scenes move, how they change, how captions and colours are drawn.
// scenes.json may name any of these; whatever it leaves out is picked here from a seed, so two videos
// from the same channel never end up with the same motion, transitions, captions and colour by default.

export const MOTIONS = ['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'pan-up', 'pan-down', 'drift', 'still'];
export const TRANSITIONS = ['fade', 'slide-left', 'slide-right', 'slide-up', 'zoom-in', 'wipe-right', 'blur', 'cut'];
/** Only used when scenes.json or look.json names them. Never add these to TRANSITIONS: that list is also drawn from at random. */
export const NAMED_TRANSITIONS = ['page-turn'];
export const CAPTION_STYLES = ['box', 'shadow', 'top-box', 'bar', 'pill', 'words'];
// Short vertical videos are watched with the sound off: big word-by-word captions in the middle unless scenes.json says otherwise.
const VERTICAL_CAPTIONS = ['words'];
const LANDSCAPE_CAPTIONS = ['box', 'shadow', 'top-box', 'bar', 'pill'];
export const GRADES = ['none', 'warm', 'cool', 'mono', 'contrast', 'faded'];

/** FNV-1a hash of a text, then a small seeded random generator (same text, same video look). */
export function seeded(text) {
  let hash = 2166136261;
  for (const char of String(text)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  let state = hash || 1;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const known = (value, list) => (list.includes(value) ? value : undefined);
/** A ready-made transition (transitions.mjs) may be named wherever one of these is. */
const ready = (value) => (/^(gl|remotion)\//.test(value ?? '') ? value : undefined);
const subset = (value, list) => (Array.isArray(value) ? value.filter((item) => list.includes(item)) : []);

/**
 * plan: the parsed scenes.json. seed: text that is different for every video (its folder name).
 * look: the channel's own look (look.mjs), or nothing. What it fixes is not picked, and a transition it fixes may follow itself.
 * Returns { captionStyle, grade, motionSet, transitionSet, scenes: [{ motion, transition }] }.
 */
export function resolveTreatment(plan, seed, look = null) {
  const named = [...TRANSITIONS, ...NAMED_TRANSITIONS];
  const random = seeded(`${seed}|${plan?.title ?? ''}`);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const some = (list, count) => {
    const pool = [...list];
    const chosen = [];
    while (chosen.length < count && pool.length) chosen.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
    return chosen;
  };
  const motionSet = subset(plan?.motionSet, MOTIONS).length ? subset(plan.motionSet, MOTIONS) : look?.motionSet ?? some(MOTIONS, 4);
  const transitionSet = subset(plan?.transitionSet, named).length ? subset(plan.transitionSet, named) : look?.transition ? [look.transition] : some(TRANSITIONS, 3 + Math.floor(random() * 2));
  const captionStyle = known(plan?.captionStyle, CAPTION_STYLES) ?? look?.captionStyle ?? pick(plan?.format === 'vertical' ? VERTICAL_CAPTIONS : LANDSCAPE_CAPTIONS);
  const grade = known(plan?.grade, GRADES) ?? look?.grade ?? pick(GRADES);

  let lastMotion = null;
  let lastTransition = null;
  const scenes = (plan?.scenes ?? []).map((scene, index) => {
    const next = (set, explicit, last) => {
      if (explicit) return explicit;
      const options = set.length > 1 ? set.filter((item) => item !== last) : set;
      return pick(options);
    };
    const motion = next(motionSet, known(scene?.motion, MOTIONS), lastMotion);
    const transition = index === 0 ? 'cut' : next(transitionSet, ready(scene?.transition) ?? known(scene?.transition, named), lastTransition);
    lastMotion = motion;
    if (index > 0) lastTransition = transition;
    return { motion, transition };
  });
  return { captionStyle, grade, motionSet, transitionSet, scenes };
}
