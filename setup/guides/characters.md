# Characters, objects and places that come back

Read this when the same invented person, animal or mascot, the same object or the same place is seen in more than one shot. Sections 1 to 4 are about characters; section 5 says what is different for objects and places. Image and video models draw everybody anew each time: hair changes colour, a scarf disappears, a scar moves to the other cheek. Viewers notice the one shot in which it is somebody else. So: fix the look once, repeat it word for word, compare every result.

Not needed for people who are seen once, crowds, hands or figures seen from far away. Never for a real person: no recognisable people, also not "someone who looks like".

## 1. Fix the look

Write `characters/<name>/look.md` before the first picture: in the video folder, or in the channel folder when the character belongs to the channel (a host, a mascot). Look there and at the path in your brief first (a Short uses the characters of its long video); a character that exists is used as it is, not invented again.

Five to seven features, no more, those by which one recognises the character:

| Feature | Example |
| --- | --- |
| Age, build, face | about 60, thin, narrow face, grey stubble |
| Hair | short grey hair, receding at the temples |
| Eyes | pale blue, deep-set |
| One thing nobody else has | dark red knitted scarf, tied once at the front |
| Clothes | brown canvas coat with four buttons, black boots |
| A mark, with its side | one scar through his left eyebrow |
| Drawing style | soft watercolour, thin ink outline |

- Name the **side** as the character's own left or right, and the **number** ("one braid, over her left shoulder; the hair on the other side is loose"). These two go wrong most often.
- The one special thing does more than the face. Make it big enough to be seen in a wide shot, and give two characters different outlines and colours.
- Then write the **identity sentence**, in English, 25 to 50 words, from these features only: "The same man in every picture: about 60, thin, ...". No mood, no place, no action.

If the clothes change in the story, write a second sentence for the second outfit; face, hair and the special thing stay.

## 2. Reference pictures

Only after the production approval; they are in its estimate. Usually three per character, plain light background, even light: the face from the front, the head and shoulders from the side, the whole body. Save them in the character's folder as `front.png`, `side.png` and `body.png`. Give the first one to the provider when you make the other two, if it takes reference pictures.

Open each and compare it with `look.md`, feature by feature. A mistake here comes back in every shot, so make a wrong one again now. Reference pictures are never a scene of the video.

## 3. Every shot

- The prompt **begins with the identity sentence, copied, not rewritten**. Then the place, one action, the shot and the light. This is the one text that is the same in all prompts, also in later videos of the channel.
- Give the reference pictures along when the provider takes them. **Flow:** `flow_character` with `front.png` as `image` and the identity sentence as `look`, then `asset:<name>` in `reference_images`; `flow_characters` shows which exist. Pictures are made with `flow_agent_images`: there the character is one entry in `references` (`image`: `asset:<name>`, `kind`: `character`), and `scene_references` names it for every scene it is in; `reference_images` is for clips. A character belongs to one Flow project, so make it again in the project of the next video. Without reference pictures (Canva, for example) the sentence carries it alone: prefer medium and wide shots, and say in your final message that the face may differ.
- **Clips:** make the first frame as a still with the reference pictures, check it, and begin the clip from it. Flow takes reference pictures or a first frame for a clip, not both. Say in the prompt that face, hair, clothes and the special thing stay as they are. Short shots hold the look better than long ones.
- Coloured light (neon, sunset) changes hair and clothes. Keep it for shots in which the character is small, or name the light and check twice.
- Make **one** shot first, compare it, and only then the others.

## 4. Compare

Lay every result beside the reference pictures. For a clip look at the first, a middle and the last picture of its row in `output/check/clips-*.png`:

- Hair: colour, length, number of braids?
- The special thing: there, and on the right side? A mirrored picture is the mistake one overlooks.
- Clothes and marks as in `look.md`?
- The same face at the end of the clip as at its start?

If only one feature is wrong, correct it in the picture (`shots.md`, section 4). Otherwise make the shot again with that feature named earlier and more exactly, within the two tries and the approved credits. After that take a shot in which the feature cannot be seen (from behind, hands, the place without the person). It is never "close enough".

## 5. Objects and places

**List first.** Before you write prompts go through all scenes and write down what is seen in more than one: characters, objects (the pan, the knife, the car, the product the video is about) and places (the kitchen, the workshop). Things in the background that nobody would miss don't belong on the list.

**Fix the look.** Each gets a folder like a character, `characters/<name>/look.md`, with three to five features and one identity sentence of 15 to 30 words:

| Feature | Object: a pan | Place: a kitchen |
| --- | --- | --- |
| Shape and size | round, about a hand and a half wide, low rim | narrow, window on the left, worktop along the back wall |
| Material and colour | black cast iron, dull | pale green tiles, light oak |
| Number of parts, with their side | one long handle, one small lip on the left rim | three shelves, one lamp over the worktop |
| Wear or mark | a light scratch near the handle | a copper kettle on the stove |

"The same pan in every picture: round black cast iron, ..." Leave out logos and writing. Size is told by comparison ("as long as her forearm"), otherwise it grows and shrinks from shot to shot.

**One reference picture** is enough: the object alone on a plain light background, from slightly above; the place empty, in a wide shot. Save it as `front.png`. In `flow_agent_images` its `kind` is `object` or `place`.

**States.** When the story changes the object, write the states in order into `look.md` ("1 whole, 2 halved, 3 grated") and name the state in every prompt. Shape, colour and material stay; a later scene never shows an earlier state again, unless the narration goes back in time.

**In every scene keep:** which hand holds it, how many there are, where things stand in the place, and the time of day while the scene plays on.

**More than ten references** don't fit into one `flow_agent_images` call: put the scenes with the same references together and make one call for each group.

**Compare** all pictures of one object side by side, not one after the other: shape, colour, number of parts, size next to the hand, state. If one is wrong, make it again as in section 4; after that take a shot in which the object is not seen.

---

This makes a character very similar, not identical. Say so when the user asks for exactly the same face.

*The method follows [muse-video-character-consistency](https://github.com/SuCicada/muse-video-character-consistency) (MIT).*
