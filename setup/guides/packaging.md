# Title and thumbnail as one pair

For the cover designer, the SEO specialist and the quality checker. A viewer sees the picture and the title together for about a second. Each has its own job, and neither repeats the other. The channel's `style.md`, `rules.md` and `memory.md` win where they say something else.

## 1. Decide the question first

Write one sentence before any title or picture: **the one question the viewer should want answered.** Title and picture both lead to that question; two different questions cancel each other out. Then name the one fact you hold back. The viewer must understand the topic, not the answer: if the title asks why, the picture and its text do not say why.

## 2. Pick how the two share the work

Each of the three options uses another row, and not the row of the channel's last video (its `covers/covers.md`).

| Pair | The title says | The picture shows |
| --- | --- | --- |
| `cause-title` | why it happened | what it led to |
| `effect-title` | what it led to | the decision, object or moment that caused it |
| `subject-picture` | what happened to it | the thing itself, large and alone |
| `contradiction` | the question behind it | something that looks impossible but is true |
| `transformation` | how it changed | before and after, side by side |
| `scale` | what it is | the thing next to something of known size, such as a person |
| `human` | the event | someone it happened to |
| `detail` | why a small thing matters | the frame with that thing marked |

The format follows the promise: a comparison gets a split picture, a hidden detail a marked frame, a transformation before and after, a big event one plain picture of it, a look inside one strong picture with nothing on it.

## 3. Give each its job

- **The picture carries the feeling:** danger, surprise, size, tension, loss. It works without reading.
- **The title carries the exact part:** the name, place, event or problem. The more exact the title, the simpler the picture may be. It makes sense without the picture.
- **Show size, don't claim it.** "Huge" and "massive" are words for something the picture can show.
- **A number stands in one place.** When it is large on the picture, the title uses its room for something else.
- **Text on the picture is optional,** at most three words, and adds a fact the title does not have. Title "Why This Company Suddenly Collapsed", picture text "17 DAYS".
- **Arrows and circles** only when there is something to find, and then the title says why it matters.

## 4. What stays true

- The pair promises only what the video keeps, and every number in it is in `research.md`. A contradiction or a before and after must be real.
- People are drawn or not recognisable: a figure, hands, a silhouette, a place somebody left. No real person's likeness and no real logos, except the owner's own photographs and the product itself (section 6).

## 5. The cover test

Do this for every option and write the answers down:

1. Cover the title. What does the picture say alone?
2. Cover the picture. What does the title say alone?
3. Same answer twice: one of them is wasted. Change the weaker one and test again.
4. Do both lead to the question from step 1, and is the answer still hidden?
5. Is the picture still clear at 168 x 94 pixels, the size in the side list?

An option that fails is not handed over.

## 6. The owner's own photograph, the real product

Only from files the user put there: `photos/me/` and `photos/products/<name>/` in the channel folder, or `photos/` in the video folder for this video alone. No photograph there: no real face and no real product on the cover; don't look for one on the internet, and don't describe a real person in words instead.

**When.** Use the face when the channel is about the person, or when the video is their own experience; it usually belongs to the pair `human` or `contradiction`. Use the product when the video is about that product; `subject-picture`, `scale` and `detail` suit it. One of the three options stays without the photograph, so the user can compare, unless they asked for it in all.

**The photograph itself.** Open it first. It has to be sharp, at least 1000 pixels on its long side, with the face or the product not cut off and not in hard coloured light. If it is not, say what a better one would look like and make the other options meanwhile.

**The person stays who they are:**

- Same face, age, skin, hair, body and glasses as in the photograph; no slimming, smoothing or making younger. Light, colour, background and crop may change, and so may ordinary clothes when the user asks.
- The expression comes from a photograph that has it. Needs surprise and there is only a smile: ask for another photograph, don't bend the face.
- The picture claims nothing that is not true: not at an event or place they were not at, not beside another real person, no injury, no uniform or white coat they don't wear in life.
- Only the channel's owner, or a grown-up who has agreed; the user says so once, write it into `photos/me/about.md` with the name. No children, no public figures, no strangers in the background.

**The product stays what it is:**

- Same shape, proportions, colour, material, number of buttons and openings, and the same label. Its own name and logo may be seen as they are on the product, never larger, never a second time beside it.
- Generators redraw small writing. Compare the label letter by letter at full size; wrong letters go into the correction call, and if they stay wrong, turn the product so that the label is small or choose a photograph from another side.
- Nothing is added that the buyer does not get, and no seal, star rating or price that is not in `research.md`.

**How to make it.** Write the prompt in this order: background, what stands in front, last the person or product with its size in the picture and the side that stays empty for the text; then the light: "lit from the left like the room, with a soft shadow on the table". End with what stays: "Keep the face exactly as in the reference".

- **Flow:** `flow_agent_images`, the file as one entry in `references` (`image`: its full path, `kind`: `character` for the person, `object` for the product), named in `scene_references`. This gives Google the photograph: the production approval says so the first time.
- **Canva:** upload, take the background away with its own tool and lay the cut-out over the background picture. The face or label stays pixel for pixel; take this way when Flow changes it twice or declines the photograph. A refusal is never talked around with other words.
- **Neither:** make the background without person or product, with an empty place of the right size, and say that the photograph still has to be laid over it.

**Compare** the result with the photograph side by side: eyes, nose, mouth, hairline, teeth, ears, glasses, hands; for a product shape, parts and letters. Then at 168 x 94 pixels: is the face or the product still the first thing one sees? Something wrong is corrected at most twice within the approved credits; after that the option without the photograph is the better one. Write into `covers/covers.md` which photograph was used and what differs from it.
