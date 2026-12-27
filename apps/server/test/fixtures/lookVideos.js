// Two plans as videos had them before the style kit. What the render gets for them is kept in inputProps.json, made with office 1.33.0.
export const seconds = { 'audio/02.mp3': 9.4, 'audio/03.mp3': 21.2, 'assets/02.mp4': 6, 'assets/03b.mp4': 5 };
export const videos = [
  { folder: 'videos/harbour-lights', plan: {
    title: 'Harbour lights', endScreen: { text: 'More about harbours' }, scenes: [
      { id: 1, visual: 'assets/01.png', text: 'One.', durationInSeconds: 7 },
      { id: 2, visual: 'assets/02.mp4', audio: 'audio/02.mp3', text: 'Two.', transition: 'blur' },
      { id: 3, audio: 'audio/03.mp3', text: 'Three.', shots: [{ visual: 'assets/03a.png', seconds: 6 }, { visual: 'assets/03b.mp4', transition: 'slide-up' }, { visual: 'assets/03c.png', motion: 'pan-up' }] },
      { id: 4, visual: 'assets/04.png', durationInSeconds: 6, template: { id: 'rendercomp/chapter-title', props: { title: 'Four' }, at: 1, seconds: 3 }, sfx: [{ file: 'sound/tick.mp3', at: 2 }] },
      { id: 5, durationInSeconds: 5 },
    ] },
    sound: { music: { file: 'sound/music.mp3', volume: 0.2 }, sfx: [{ scene: 3, at: 0.2, file: 'sound/whoosh.mp3', volume: 0.6 }] } },
  { folder: 'videos/shorts/tide', plan: {
    format: 'vertical', motionSet: ['drift'], transitionSet: ['cut', 'fade'], grade: 'cool', burnCaptions: false, music: 'sound/short.mp3',
    scenes: [{ id: 1, visual: 'assets/01.png', durationInSeconds: 4 }, { id: 2, visual: 'assets/02.png' }, { id: 3, visual: 'assets/03.png', motion: 'still' }] },
    sound: {} },
];
