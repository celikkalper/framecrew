# Shots: camera, light and framing

Read this before you write the prompts of a video. For hands, tools and animals in motion `clip-prompts.md` comes on top, for characters, objects and places that come back `characters.md`.

## 1. Write what can be seen

A model cannot draw "tense", "epic" or "sad". Say what a camera would record:

| Instead of | Write |
| --- | --- |
| tense | his thumb rubs the edge of the envelope, he looks at the door, not at the letter |
| lonely | one lit window in a dark row of houses, a single plate on the table |
| epic | a rider as small as a fingernail at the foot of a cliff that fills the frame |
| cold | breath in front of the mouth, frost on the inside of the pane |

Words such as "masterpiece", "8k" or "award-winning" say nothing either; leave them out.

## 2. Four things in every prompt

1. **Size and angle:** wide, medium, close, detail; from eye level, from below, from above. Low makes something large and strong, high makes it small.
2. **Light with a source:** where it comes from, its colour, what stays dark. "Warm light from an oil lamp on the left, the right half of the face in shadow", not "dramatic lighting".
3. **Depth:** something in front, the subject, something behind it. This gives a still room for the render's slow movement.
4. **One subject:** say what the eye should find first. The rest is quieter or darker.

**A scene with several things in it** is written in layers, in this order: the background, then what stands in front of it, last the main thing with its action. One sentence for each, and where it is ("behind her, on the left"). A simple picture with one thing does not need it. With a character that comes back, its identity sentence still stands before everything else (`characters.md`).

**What the picture is for** closes the prompt, in a few words taken from the channel's subject and format: "Still for a calm history documentary", "Step picture for a cooking video, the hands must be easy to follow". It tells the model how serious, how clear and how detailed the picture has to be. Keep it general: no channel name, and "no writing in the picture" beside it, otherwise a model likes to add a title.

**Clips: one camera move or none.** Slowly closer, slowly sideways along with the subject, or fixed. Never two in one clip ("circles and zooms in"). Give the move a reason: closer when something is understood, sideways when somebody walks, back when the size of a place matters.

| The sentence | A shot that fits |
| --- | --- |
| Introduces a place | wide, fixed or slowly sideways |
| Names a detail or a proof | detail, slowly closer |
| Turns the story | the same place from another side, changed |
| Compares sizes | both things in one picture, from the side, fixed |

**Shots that follow each other:** change the size or the angle clearly, otherwise the cut looks like a mistake. Whoever walks to the right goes on to the right in the next shot. Two people who talk look at each other: one to the right, the other to the left.

## 3. Vertical (9:16)

The render is 1080 x 1920. Measured from the top:

| Part of the picture | What belongs there |
| --- | --- |
| top 10 % | background only, the apps lay their own bar over it |
| 10 to 50 % | **the face, the hand, the thing it is about** |
| 50 to 70 % | body, table, ground: here captions stand if they are switched on (`words`, in the middle, just below half) |
| bottom 20 % and the right edge | nothing important: title and buttons of the apps |

- Say it in the prompt: "vertical picture, her face in the upper third, the lower half is her dark coat and the table".
- One person or thing per picture. Two people stand one behind the other, one near, one further back, not side by side.
- Height helps: trees, stairs, towers, a road that leads upwards.

**From a landscape picture to a vertical one:** the render cuts out the middle; of a 16:9 picture not quite a third of its width is left. Before you use a picture of the long video in a Short, open it and imagine that strip:
- Subject whole and in the middle: use it.
- Subject at the side, two people, a map, a chart, a wide landscape: make a new vertical picture and move the subject into the upper half. Do not stretch, and do not write "the same picture, vertical": describe it anew. With reference pictures the provider can keep person and place.
- New pictures cost credits and belong in the production approval of the Short.

**From vertical to landscape** the other way round: the subject into the left or right third, and the place it is in on the other side.

## 4. Correct a small mistake, don't start again

One detail is wrong (a fifth button, the wrong hand, a lamp that should be off) and the rest is right: change that detail and keep the picture. A new prompt throws away what was good, and something else goes wrong instead.

- Write **only the change, and then that nothing else changes**: "Change only the scarf: dark red instead of blue. Everything else stays exactly as it is: composition, angle, face, hands, background, light and colours." One change per try; two at most, when they belong together.
- Give the picture along. **Flow:** `flow_agent_images` with the picture in `references` (`image`: its full path, `name`: for example `scene 7`, `kind`: `picture`) and this name in `scene_references` of its scene; its `scenes` text is the sentence above. Other providers: the picture as reference or edit picture, if they take one. Without that (Canva's `generate-image`, for example) make it again with the detail named earlier and more exactly.
- In `scenes.json` the `prompt` stays a full description: put the right detail into it, not the sentence with "change only".
- Lay the new picture beside the old one: is the mistake gone, and is everything else really the same? If something else moved, go back to the first picture, not to the corrected one.
- It is a new picture for the provider: it counts as one of the two new tries and belongs to the approved credits.
- Start again when the composition, the action or the whole picture is wrong, or when the first correction did not hold.

**The same thing in another state** (the whole apple, then the cut one; the street before and after) is made the same way: the accepted picture goes along, and only the state changes. Seen from the same place the viewer understands the change at once. The change has to be plain at first sight, otherwise it counts as the same picture twice; for the other shots of the thing choose another angle.

## 5. Pictures of the past are shown as pictures, not as proof

A made picture must never pass for a real document. Viewers believe an old photograph, and a false one damages the channel.

- Don't make a newspaper page, a letter, a file, a certificate, a seal, a poster or a "found" photograph that looks genuine: no invented headline, date, stamp, archive number or signature, no scratches, sepia and white border that only say "this is real".
- Show the event so that one sees it is depicted: a painting, an engraving, a drawing, paper cut-outs, a model, or an acted scene in clean modern light. Say it in the prompt: "an illustration, clearly drawn, not a photograph".
- The story needs a newspaper or a letter: show it from far away, folded, or from behind in somebody's hand, nothing on it to read. What it says belongs into an overlay, and only when `research.md` has the source.
- A real document or photograph is better than any picture of it, when its source and its right of use are known. Write both into `publish.md`.
- No invented "photograph" of a real event or a real person.

*Parts follow the shot and reframing skills of [OpenTV](https://github.com/nexu-io/opentv) (Apache 2.0).*
