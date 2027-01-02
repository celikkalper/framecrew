# Style kit: a channel's own look

A channel that has a fixed look writes it down once in `look.json`; the render then builds every video in it. Without the file nothing changes: each video gets its own look as before.

## look.json

Place: `workspace/channels/<slug>/look.json`. A `look.json` in a video folder, or `"look": {...}` in `scenes.json`, changes single fields for that video. What `scenes.json` says itself (`transition`, `grade`, `burnCaptions`...) wins over all of them.

```json
{
  "fonts": { "display": { "family": "Bold Font", "file": "brand/fonts/bold.woff2" }, "hand": { "family": "Hand Font", "file": "brand/fonts/hand.woff2" } },
  "colors": { "ink": "#16202e", "paper": "#ffffff", "ground": "#f3f1ec", "accent": "#e0a83a", "loss": "#d9483b", "gain": "#4fae9c", "board": "#22302c", "chalk": "#f5f1e6" },
  "transition": "page-turn",
  "shotTransition": "page-turn",
  "motionSet": ["zoom-in", "zoom-out", "pan-left", "pan-right"],
  "grade": "none",
  "burnCaptions": false,
  "maxShotSeconds": 8.5,
  "intro": { "file": "brand/intro.mp4" },
  "music": { "underVoice": 28 },
  "references": ["brand/characters/character-sheet.jpg"]
}
```

- `burnCaptions: true` writes the captions into the picture. Without it they only lie beside the video as `output/captions.srt`: leave it out unless the user asked for it.
- Every field is optional; `captionStyle` and `sourceLabel` exist too. Colours that are left out come from `palette.json`, else they are neutral. Without fonts the office's own Onest is used.
- Paths start at the folder of the `look.json` and may not leave it. Use only fonts the user has the right to use.
- `display` writes numbers and titles, `hand` the small lines. `ink` is lines and writing, `paper` the ground of stickers.
- A mistake (broken JSON, unknown field, missing file, wrong colour code) stops the render with a sentence that names it. Correct the mistake; never take a field out only to make a finding go away.
- `transitions`: the channel's own transition for each relation, e.g. `{ "chapter": "page-turn", "place": ["gl/WhipPan", "gl/LensPush"] }` (`setup/guides/transitions.md`). In a video with a `cuts.json` the editor's choice counts: `transition` is then the signature for new chapters, and `shotTransition` is not used.
- `page-turn`: the new picture comes in from the side behind a slanted edge with a thin line in `accent`. It is only used where it is named.

## Writing on a scene: `overlays`

Picture providers misspell words and numbers. Leave writing out of the prompts and lay it over the picture:

```json
{ "id": 7, "text": "...", "visual": "assets/07.png", "overlays": [
  { "type": "sticker", "text": "$8 SHORT", "sub": "basically a tie", "tone": "loss", "x": 72, "y": 22, "say": "eight dollars", "seconds": 3 },
  { "type": "board", "x": 70, "title": "DAY 2", "lines": [
      { "text": "6 cups", "value": "$18.20", "say": "six cups" },
      { "text": "1 ticket", "value": "-$27.00", "tone": "loss", "say": "the ticket" } ],
    "total": { "text": "Today", "value": "-$8.80", "tone": "loss" } },
  { "type": "counter", "label": "DAYS", "from": 12, "to": 15, "goal": 40 },
  { "type": "source", "text": "City price list, July 2026", "say": "six cups" } ] }
```

| Type | For | Not for |
| --- | --- | --- |
| `sticker` | one number or one to three words the scene turns on | a whole sentence, something on every scene |
| `board` | a calculation or a list that grows with the narration, at most 6 lines | one single number |
| `counter` | how far something has come towards a goal that returns in the video | a number that appears once |
| `source` | where a number on the screen comes from; it must stand in `research.md` | decoration |

- `x`, `y`: the middle of the piece in per cent of the screen. The board hangs from the top and the counter sits at the top right unless you place them.
- When: `say` (the words in the narration, exactly as spoken) or `at` (seconds into the scene); `seconds` is how long, otherwise to the end of the scene. `tone`: `neutral`, `accent`, `gain`, `loss`.
- Place them where the picture is empty: no face, no hand, not the thing the sentence is about. With `reframe` or camera motion look at the closer framing as well.
- Text gets smaller until it fits; when it cannot be read any more the render stops and names it. Shorten it then.
- To be read, a piece needs 0.3 seconds a word and 0.6 to be found. A shorter one is a `WARN`, as are two pieces on each other.
- Words are in the video's language. Two pieces at a time are enough; most scenes need none.

## Timed by the voice: `say`

Works in overlays, in the lines of a board, in `shots` (from which word that shot is seen), in `reframe` and in a scene's `template`. Every line of a board whose figure is read out needs its own `say`. `npm run speech -- "<video folder>"` checks it. The time comes from the `.srt` beside the recording (`audio/07.mp3` and `audio/07.srt`), else it is estimated from the text, and the report says so. Case, punctuation and quotes do not matter; numbers must be written as in the `.srt` ("sixty nine", not "69"). `"nth": 2` takes the second time the words are said. Words that are not found are a `WARN [say]`.

## Closer to the same picture: `reframe`

`{ "visual": "assets/07a.png", "reframe": { "say": "but look at the receipt", "x": 64, "y": 38, "scale": 1.45 } }`

Cuts to a closer framing while the picture is on the screen; that is still one use of it. `x`, `y`: what lies in the middle then; `scale` at most 1.6. Choose a place with a reason: the face that reacts, the object that is named. Never cut a head off. Use it when a picture stands longer than `maxShotSeconds`; for a new thought take a new shot.

## The last picture of a clip: `hold`

`{ "visual": "assets/12.mp4", "hold": 3 }`

The clip plays once at its own speed, then its last picture stands for up to `hold` seconds (4 at most) under a slow movement. For a clip that is a little shorter than its sentence and ends calmly. Not for one that stops in the middle of a movement, and never instead of a missing shot.

## The channel's intro

`"introAfter": 1` in `scenes.json` plays the intro of the look after scene 1, whole and with its own sound; the music is silent meanwhile. Put it after the hook. Not in vertical videos.

## Music

`sound.json` may hold several pieces: `{ "music": [ { "file": "sound/a.mp3", "fromScene": 1, "toScene": 9 }, { "file": "sound/b.mp3", "fromScene": 10 } ], "underVoice": 28 }`. They go over into each other softly. `underVoice` (here or in the look) is how many dB the music lies under the voice; the render measures both. A `volume` written on a piece wins.

## Two short examples

**A sum that is worked out:** one picture for the whole calculation, `board` with a `say` in every line, `source` from the first number on, `reframe` to the face when the total comes. No sticker: the total is the point.

**A turn in the story:** the shot changes with `say` on the very word, a `sticker` with the one number, nothing else. The next scene is free of writing.
