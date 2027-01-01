# Three.js scenes

For the visual director (and any agent that draws). A Three.js scene is a small web page the Explainer engine films frame by frame: a silent mp4, no credits, no style template needed.

## When

| The sentence shows... | Use |
| --- | --- |
| a place, a person, a mood | a picture from the image provider |
| a flat drawing, map, chart, print look, much writing | Canvas (Explainer style or guide) |
| a thing with depth: a machine, a building, a product, a cutaway, sizes compared, something stacked, poured, taken apart, orbited | **Three.js** |
| a look an Explainer style already has | that style |

## Steps

1. `npm run explainer -- start three "<video folder>/explainer/<name>"` writes `index.html` with light, shadow, floor, camera and materials.
2. People, a car, a plane, a robot or a cat are ready made: see "Ready models". Don't build those again. Outdoors (sea, sky, weather, hills): see "Nature".
3. Write in one line what is seen, what changes, and where the camera ends. One subject, one change, one camera move per clip.
4. Build it, then look: `npm run explainer -- still <project> <out.png> --at <second>` at the start, middle and end. Open the pictures. Fix, look again.
5. `npm run explainer -- check <project> --aspect 16:9` until `passed: true`, then `npm run explainer -- build <project> "<video folder>/assets/NN.mp4" --aspect 16:9` (9:16 for Shorts). Put it into `scenes.json` as that scene's `visual`.

## Ready models

`npm run explainer -- model` lists them; `npm run explainer -- model person <project>` copies `person.js` into the project and prints how it is used:

```js
import { createPerson } from "./person.js";
const person = createPerson({ colors: { shirt: "#3b6ea5", sleeve: "#345f8e" } });
scene.add(person.group);
// in st.start: pose() moves the parts, you move the group
person.pose(t, { mode: "walk" });
person.group.position.z = lerp(-2, 2, t / DURATION); // about 0.8 m a second, so the feet don't slide
```

| Model | Size | Modes |
| --- | --- | --- |
| `person` | 1.7 m | walk, idle, wave |
| `car` | 4 m long | still, drive |
| `plane` | 34 m long | fly, still (`gear: 1` wheels out) |
| `robot` | 1.9 m | idle, patrol |
| `cat` | 0.45 m | loaf, hop |

They are in real metres, look towards +Z and are toy-like: good for scale, crowds, everyday scenes and explaining, wrong for a serious or realistic scene. Always give them the video's own colours, and don't let the same model lead two videos in a row. Several people: make one with other colours each and start their `pose` at different times (`t + 0.7`).

## Nature: sky, sea, land, weather

`npm run explainer -- model nature <project>` copies `nature.js` and prints every setting. For a scene outdoors it takes the place of `createPhysicalWorld`: delete the starter's `world` and its `renderToStage`.

```js
import { createNature } from "./nature.js";
const nature = createNature({ time: "storm", waves: 2, lightning: [2.4] });
nature.scene.add(ship); // built from THREE parts as usual, castShadow on
st.start((t) => {
  nature.film(st, t, (time) => { // called several times for one frame: use `time`, not `t`
    nature.float(ship, 0, -6, time, { size: 20, turn: 0.4, sink: 0.5 });
    nature.look([lerp(4, 7, time / DURATION), 2.4, 14], [0, 3, -6], { fov: 40 });
  });
  // writing goes on top here; nature.project(st, x, y, z) gives the place of a thing in the picture
});
```

| Wanted | Setting |
| --- | --- |
| moment and weather | `time`: day, sunset, night, storm, overcast, snow |
| lake, sea, heavy sea | `waves`: 0.05, 0.5, 2.5 (metres) |
| land instead of water, mountains behind | `sea: false`, `hills: 300`, `ground: "#7c8a5a"` |
| mist | `fog`: 0.2 light, 0.6 thick |
| rain, snow, lightning | `rain: 0.7`, `snow: 0.7`, `lightning: [seconds]` |
| only the subject sharp | `look(eye, target, { blur: 0.03 })`; more for small things close by |

- The sun stands at the far end of the picture. `sun: [degrees to the right, degrees high]` moves it: 90 lights from the side, 180 from behind the camera. Against the light a dark subject becomes a silhouette; turn the sun to 60 or more when it has to be seen well.
- Things in the water get no mirror image and throw no shadow on it; on land they do. Keep the camera at least a wave's height above the water.
- Movement is blurred by itself. Lightning is a bright flash: at most three in one second, never a flicker.
- It looks filmed, but it is a drawing: never pass it off as footage of a real event or place. A mood or a landscape without a subject is still better as a picture from the image provider.

## Rules that keep it working

- **Pure function of `t`.** Frames are drawn out of order. No `Math.random()` (use `createRng(seed)`), no `Date.now()`, no `position.x += ...`, no `AnimationMixer.update(delta)` (use `mixer.setTime(t)`), no physics that runs on: work the position out from `t`.
- **Make once, move often.** Geometry, materials and textures outside `st.start`; inside it only position, rotation, scale, colour, light and camera.
- **Eases** in `Easing`: linear, easeOutQuad, easeOutCubic, easeOutQuart, easeOutQuint, easeOutExpo, easeInCubic, easeInExpo, easeInOutCubic, easeInOutQuart, easeInOutQuint, easeOutBack. Other names do not exist.
- **Many equal things** are one `THREE.InstancedMesh`, not hundreds of meshes.
- **`world.renderToStage(st)`** once per frame, then writing on top with `st.drawText`. Never start a loop of your own.
- **Files**: only from the project folder or the engine. `GLTFLoader` is at `three/addons/loaders/GLTFLoader.js` (the starter has the import map for it); await the model before `st.start`. Models and textures must be your own, the user's, or CC0 (note the source); no brand products, logos or known characters.

## Rules that make it look good

For speed, energy, charts, numbers and writing read `setup/guides/motion.md`.

- **Scale is told by neighbours**: put a person, a door or a car next to the thing.
- **Light**: one key light with a visible shadow side. Change `world.sun.position` before adding lights. A dark world needs a rim light so the shape reads.
- **Materials** say what a thing is: `PhysicalMaterials.paper / stone / brushedMetal / glass / matteCeramic`. At most three materials and one accent colour. If the video or the channel has a `palette.json`, its `roles` are the colours.
- **Edges**: real things have no razor edges. Use `ExtrudeGeometry` with a bevel or `RoundedBoxGeometry` (`three/addons/geometries/RoundedBoxGeometry.js`) instead of a bare `BoxGeometry` for the subject.
- **Cutaway**: `renderer.localClippingEnabled = true` and a `THREE.Plane` in `material.clippingPlanes`, with a brighter material inside.
- **Taking apart**: move each part along the line it is mounted on, one after another, and leave time to see each.
- **Camera**: `lerp` between two positions with an ease; lens 28 to 40 degrees; low for big things, high for layouts. It never stands still, and it never spins without a reason.
- **Vertical** (`st.isPortrait`): move the camera back and stack things instead of shrinking them.
- **Numbers and labels**: few and large, tied to the thing with `projectWorldToStage`; figures only from `research.md`.

## If it goes wrong

| Seen | Cause |
| --- | --- |
| black or empty | the camera is inside something, or `renderToStage` is missing |
| floating things | no shadow: `castShadow`, or the thing is outside `shadowSpan` |
| plastic look | roughness the same everywhere, or no bevel |
| differs from frame to frame | something is not worked out from `t` |
| everything trembles with `nature` | a position comes from `t` instead of the `time` given to the function |
| very slow | too many meshes or 4K textures: use instances, 1024 px textures |
