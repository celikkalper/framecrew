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

*Parts follow the shot and reframing skills of [OpenTV](https://github.com/nexu-io/opentv) (Apache 2.0).*
