# From one picture to the next

The editor decides how every picture of a video becomes the next one. The choice is written into `cuts.json` in the video folder; the render does the rest. Free, no credits. There are 520 ready-made transitions (501 of gl-transitions, 19 of Remotion) and the office's own; a good video uses four or five of them.

## 1. Look before you choose

`npm run transitions -- look "<video folder>"` writes `output/check/cuts.md` and `cuts-N.png`: every change with the picture that leaves on the left and the one that comes on the right, and the words spoken there. Open every `cuts-N.png` with Read. Do not choose from file names or prompts.

## 2. Name the relation

For each change ask: what do these two pictures have to do with each other, and what does the sentence do there?

| relation | when | what it looks like |
|---|---|---|
| `same` | the subject or the thought goes on. **Most changes** | a cut, now and then a short fade |
| `detail` | closer to, or away from, the same thing | the camera moves in |
| `place` | somewhere else, the story moves on | the camera swings or slides over |
| `time` | later, earlier, a memory, a year | a soft dissolve or blur |
| `contrast` | two things set against each other | one side pushes the other away |
| `reveal` | the answer, the surprise, the number everybody waited for | the picture opens; once or twice in a video |
| `chapter` | a new part begins | the channel's own signature (Margin: a turned page) |

In doubt it is `same`. A transition says something; where there is nothing to say, cut.

## 3. Write cuts.json

```json
{ "changes": [
  { "to": "01.2", "relation": "detail", "why": "same man, closer: the steam on his glasses" },
  { "to": "02", "relation": "chapter", "why": "the morning starts again at six" },
  { "to": "02.3", "relation": "place", "transition": "gl/LensPush", "seconds": 0.7, "params": { "direction": [0, 1] }, "why": "from the desk up to the map" }
] }
```

`to` is the picture that comes: `02` is the change into scene 2, `02.3` into its third shot. Every change needs a line. Without `transition` the office takes the one this video uses for that relation (the same all through the video, another one in the next video). Name one yourself only where the pictures ask for it:

- **Direction:** go where the picture goes. A person walks to the right: the next picture comes from the right. Do not swing left and then right again.
- **Shape and light:** round to round (`gl/LensWipe`), bright to bright (`gl/LightWipe`), smoke or steam (`gl/SmokeDissolve`).
- **Material:** paper, ink and comic panels suit drawn channels (`gl/PaperTear`, `gl/InkBleed`, `gl/ComicPanels`); camera moves suit photographs and film.
- **Length:** 0.3 to 0.7 seconds; 0.8 to 1.2 for a dissolve or a chapter. Fast speech wants short ones. Allowed: 0.15 to 2.

`npm run transitions -- find <English words>` searches all of them, `info <name>` shows the settings, `list` the usual set for each relation. Cubes, spins, glitches and explosions are there too; they need a reason in the story.

## 4. Check

`npm run transitions -- check "<video folder>"`: every change has a relation and a known transition, at most 40 % catch the eye, never the same striking one three times in a row. The render says the same as `[cuts]` in `output/check/report.md`, and writes what was used into `output/treatment.json` (`changes`).

After the draft look at the moments of the striking ones in the video. If the transition is noticed before the picture, make it shorter or a cut.

## The channel's own set

`transitions` in `look.json` fixes the choice for a channel, for single relations or all: `{ "transitions": { "chapter": "page-turn", "place": ["gl/WhipPan", "gl/LensPush"], "same": "cut" } }`. With several names each video takes one. A `transition` in `look.json` without a set becomes the signature for `chapter`. As soon as there is a `cuts.json`, `shotTransition` no longer counts.

Without `cuts.json` everything stays as it was: the render picks.
