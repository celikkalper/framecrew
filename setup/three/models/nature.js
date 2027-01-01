// Sky, clouds, sea, land, rain, snow and lightning, filmed with motion blur and soft focus.
//   const nature = createNature({ time: 'sunset', waves: 0.6, clouds: 0.5 });
//   nature.scene.add(boat);
//   in st.start: nature.film(st, t, (time) => { nature.float(boat, 0, 0, time); nature.look([4, 1.2, 6], [0, 0.6, 0]); });
// It takes the place of createPhysicalWorld: no second world beside it, and film() instead of renderToStage().
// The function given to film() is called several times for one picture, each time with a slightly later `time`: place everything from `time`, not from `t`.
// time: day, sunset, night, storm, overcast, snow. Everything else has a fitting value of its own and can be changed:
//   sun: [direction in degrees (0 = far end of the picture, -Z; 90 = right), height in degrees]   clouds: 0 to 1   fog: 0 to 1   wind: [x, z] metres a second
//   sea: false for land   waves: height in metres (0.05 lake, 0.5 sea, 2.5 storm)   ground: '#7c8a5a' colour of the land   hills: height of the far hills in metres
//   rain: 0 to 1   snow: 0 to 1   lightning: [2.4, 5.1] seconds at which it strikes   exposure: 1   seed: 7
//   samples: 12 pictures added up for one (2 for a quick look, 24 for fast things)   shutter: 0.5
// look(eye, target, { fov: 35, focus: metres or 'target', blur: 0 to 0.1, roll }) is the camera; surface(x, z, time) gives the height of sea or land.
// Units are metres, Y is up, the water lies at y = 0. Same `t`, same picture.
import * as THREE from 'three';

const TIMES = {
  day: { sun: [35, 38], zenith: '#2c66b0', horizon: '#b4d3ea', glow: '#fff1d2', light: '#fff3dd', power: 3.4, cloud: '#ffffff', shade: '#8fa3ba', deep: '#05334a', scatter: '#1c8a8c', clouds: 0.42, fog: 0.12, waves: 0.45, exposure: 0.82 },
  sunset: { sun: [-12, 5], zenith: '#27416f', horizon: '#f0a062', glow: '#ff9a3c', light: '#ffb06a', power: 3.2, cloud: '#ffc08a', shade: '#5b4a6b', deep: '#06202f', scatter: '#1b5f66', clouds: 0.5, fog: 0.2, waves: 0.4, exposure: 0.85 },
  night: { sun: [20, 32], zenith: '#04070f', horizon: '#152238', glow: '#8fa9d4', light: '#a9c0ea', power: 0.9, cloud: '#33445f', shade: '#0a101c', deep: '#010810', scatter: '#062430', clouds: 0.3, fog: 0.15, waves: 0.3, exposure: 1.5, stars: 1 },
  storm: { sun: [-30, 24], zenith: '#232b33', horizon: '#6d7a80', glow: '#8d979a', light: '#b8c4c8', power: 1.1, cloud: '#7c878c', shade: '#1b2127', deep: '#04161b', scatter: '#1d5350', clouds: 0.95, fog: 0.55, waves: 2.2, exposure: 0.95, rain: 0.7 },
  overcast: { sun: [30, 45], zenith: '#8c9aa6', horizon: '#c3ccd1', glow: '#dfe3e4', light: '#e6eaec', power: 1.5, cloud: '#d8dee1', shade: '#8a959e', deep: '#0c2c36', scatter: '#2c6a68', clouds: 0.9, fog: 0.4, waves: 0.5, exposure: 0.8 },
  snow: { sun: [25, 20], zenith: '#8e9cac', horizon: '#d5dbe0', glow: '#e9ebec', light: '#e9eef4', power: 1.5, cloud: '#dfe4e8', shade: '#98a4b0', deep: '#102a34', scatter: '#2f5f66', clouds: 0.9, fog: 0.6, waves: 0.1, exposure: 0.8, snow: 0.7, sea: false, ground: '#e8eef4' },
};
const WAVES = 14;
const GRAVITY = 9.81;

const random = (seed) => { let state = (seed * 2654435761) >>> 0; return () => { state = (state + 0x6d2b79f5) >>> 0; let n = Math.imul(state ^ (state >>> 15), 1 | state); n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n; return ((n ^ (n >>> 14)) >>> 0) / 4294967296; }; };
const linear = (color) => new THREE.Color(color);
/** Points spread evenly, for the lens and the edge of a pixel. */
const halton = (index, base) => { let result = 0; for (let f = 1 / base, i = index; i > 0; i = Math.floor(i / base), f /= base) result += f * (i % base); return result; };

const NOISE = /* glsl */`
float hash21(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash21(i), hash21(i + vec2(1,0)), f.x), mix(hash21(i + vec2(0,1)), hash21(i + vec2(1,1)), f.x), f.y); }
float fbm(vec2 p, int octaves){ float sum = 0., size = .5, total = 0.; mat2 turn = mat2(.8, .6, -.6, .8);
  for (int i = 0; i < 7; i++) { if (i >= octaves) break; sum += size * noise(p); total += size; p = turn * p * 2.03 + 17.1; size *= .5; } return sum / total; }
`;
const SKY = /* glsl */`
uniform vec3 uSun, uZenith, uHorizon, uGlow, uCloud, uShade, uBolt; uniform vec2 uWind; uniform float uTime, uClouds, uStars, uFlash, uSeed, uDisc;
vec3 clearSky(vec3 d){
  float up = max(d.y, 0.);
  vec3 c = mix(uHorizon, uZenith, 1. - exp(-up * 3.6));
  float s = max(dot(d, uSun), 0.);
  c += uGlow * (pow(s, 6.) * .22 + pow(s, 48.) * .5) * mix(1., exp(-up * 2.), .5);
  return c;
}
vec3 skyColor(vec3 d, int octaves){
  d.y = max(d.y, .002);
  vec3 c = clearSky(d);
  float s = max(dot(d, uSun), 0.);
  float cover = 0.;
  if (octaves > 0) {
    vec2 p = d.xz / (d.y + .16) * 1.15 + uSeed * 7.3 + uWind * uTime * .012;
    float bend = fbm(p * .7 + 3.7, 2);
    float here = fbm(p + bend * .9, octaves);
    float edge = mix(.78, .2, uClouds);
    cover = smoothstep(edge, edge + .26, here) * smoothstep(.0, .09, d.y + .03);
    // A second look a little towards the sun tells which side of a cloud is in the light.
    float there = fbm(p + bend * .9 + normalize(uSun.xz + 1e-4) * .16, max(octaves - 1, 1));
    float lit = clamp(.5 + (here - there) * 3.2 + (1. - smoothstep(edge, edge + .5, here)) * .35, 0., 1.);
    vec3 cloud = mix(uShade, uCloud, lit) + uGlow * pow(s, 10.) * .45 * (1. - cover * .6);
    float near = exp(-pow(distance(normalize(d.xz), normalize(uBolt.xz)) * 2.2, 2.));
    cloud += vec3(.75, .82, 1.) * uFlash * (.05 + near * .75) * (.25 + lit);
    cover *= mix(.97, .55, exp(-d.y * 14.));
    c = mix(c, cloud, cover);
  }
  if (uStars > 0. && d.y > .02) {
    vec2 g = vec2(atan(d.x, d.z) * 90., asin(d.y) * 110.); vec2 cell = floor(g); float pick = hash21(cell + uSeed);
    if (pick > .972) { vec2 at = vec2(hash21(cell + 3.1), hash21(cell + 7.7)) * .7 + .15; c += uStars * (1. - cover) * smoothstep(.16, .0, length(fract(g) - at)) * (pick - .97) * 45. * (.8 + .2 * sin(uTime * 3. + pick * 900.)); }
  }
  // The disc, seen through thin cloud only.
  c += uGlow * uDisc * smoothstep(.99985, .99996, dot(d, uSun)) * (1. - cover);
  if (uFlash > 0.) {
    float side = atan(d.x, d.z) - atan(uBolt.x, uBolt.z); side = mod(side + 3.14159, 6.28318) - 3.14159;
    float high = asin(d.y);
    if (abs(side) < .5 && high < .42) {
      float path = (fbm(vec2(high * 14., uBolt.y * 31.), 5) - .5) * .34 * smoothstep(.0, .25, high + .05);
      float branch = (fbm(vec2(high * 22., uBolt.y * 57.), 5) - .5) * .5 + (.24 - high) * .35;
      float line = .0011 / (abs(side - path) + .0009) + (high < .24 ? .0004 / (abs(side - path - branch * step(0., .24 - high)) + .0008) : 0.);
      c += vec3(.8, .87, 1.) * uFlash * line * line * 2.2 * smoothstep(.42, .3, high);
    }
  }
  return c;
}
`;
const FOG = /* glsl */`
uniform float uFog;
vec3 veil(vec3 c, vec3 from, vec3 at){ vec3 way = at - from; float far = length(way); vec3 d = way / max(far, .001); d.y = .035;
  return mix(c, clearSky(normalize(d)) + vec3(.75, .82, 1.) * uFlash * .12, 1. - exp(-far * uFog)); }
`;
const SEA_VERTEX = /* glsl */`
uniform vec4 uWave[${WAVES}]; uniform float uSteep, uTime; uniform vec3 uCentre; varying vec3 vAt; varying vec2 vRest; varying float vCrest;
void main(){
  vec3 p = position; p.xz += uCentre.xz; vRest = p.xz; vCrest = 0.;
  float far = length(position.xz);
  for (int i = 0; i < ${WAVES}; i++) { vec4 w = uWave[i]; float k = length(w.xy); float a = w.z * (1. - smoothstep(60. / k, 260. / k, far)); float f = dot(w.xy, vRest) - sqrt(${GRAVITY} * k) * uTime + w.w;
    p.xz -= w.xy / k * a * uSteep * sin(f); p.y += a * cos(f); vCrest += uSteep * k * a * cos(f); }
  vAt = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const SEA_FRAGMENT = /* glsl */`
uniform vec4 uWave[${WAVES}]; uniform vec3 uDeep, uScatter, uLight; uniform float uSteep, uHeight; varying vec3 vAt; varying vec2 vRest; varying float vCrest;
${NOISE}${SKY}${FOG}
vec2 ripple(vec2 p){ const float e = .07; float h = fbm(p, 4); return vec2(fbm(p + vec2(e, 0), 4) - h, fbm(p + vec2(0, e), 4) - h) / e; }
void main(){
  vec3 eye = cameraPosition - vAt; float far = length(eye); vec3 v = eye / far;
  vec2 slope = vec2(0.);
  for (int i = 0; i < ${WAVES}; i++) { vec4 w = uWave[i]; float k = length(w.xy); slope -= w.xy * w.z * sin(dot(w.xy, vRest) - sqrt(${GRAVITY} * k) * uTime + w.w) * (1. - smoothstep(90. / k, 420. / k, far)); }
  float rough = .06 + .32 * smoothstep(.0, 1.2, uHeight);
  // Small ripples go two ways, so they never look like a pattern sliding along. Far away they are too small to see and only make the water duller.
  slope += (ripple(vRest * 1.7 + uWind * uTime * .22) + ripple(vRest.yx * 2.9 - uWind.yx * uTime * .3 + 9.)) * rough * exp(-far * .022);
  slope += ripple(vRest * .28 - uWind * uTime * .07) * rough * .5 * exp(-far * .005);
  vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
  n = normalize(n + v * max(0., .02 - dot(n, v)));
  float facing = max(dot(n, v), 0.); float mirror = .02 + .98 * pow(1. - facing, 5.);
  mirror *= mix(1., .72, smoothstep(40., 900., far));
  vec3 r = reflect(-v, n); r.y = abs(r.y) + .03 * smoothstep(20., 300., far); r = normalize(r);
  vec3 sky = skyColor(r, 3);
  float through = pow(max(dot(-v, normalize(vec3(uSun.x, .12, uSun.z))), 0.), 3.) * smoothstep(-.2, 1., vAt.y / max(uHeight, .05));
  vec3 body = uDeep * .55 + uScatter * (.10 + .55 * through + .18 * clamp(vAt.y / max(uHeight, .05), 0., 1.)) * (.35 + .65 * max(uSun.y, .15) + through);
  vec3 h = normalize(uSun + v); float tight = mix(420., 60., smoothstep(5., 500., far));
  vec3 glint = uLight * pow(max(dot(n, h), 0.), tight) * (tight + 8.) * .012 * smoothstep(-.02, .06, uSun.y);
  vec3 c = mix(body, sky, mirror) + glint;
  // White water where the crests fold over, torn up by noise.
  float torn = fbm(vRest * 1.3 + uWind * uTime * .05, 5); float foam = smoothstep(.34, .72, vCrest + (torn - .5) * .9) * smoothstep(.35, 1.4, uHeight) * smoothstep(.35, .62, fbm(vRest * 5.5, 4) + .1);
  float streak = smoothstep(.6, .8, fbm(vec2(dot(vRest, normalize(uWind + .001)) * .18, dot(vRest, normalize(vec2(-uWind.y, uWind.x) + .001)) * 1.6), 5)) * smoothstep(1.1, 2.4, uHeight) * .35;
  c = mix(c, clearSky(vec3(0., 1., 0.)) * .8 + uLight * .22 * max(uSun.y, .25), clamp(foam + streak, 0., 1.) * .85);
  gl_FragColor = vec4(veil(c, cameraPosition, vAt), 1.);
}`;

export function createNature(options = {}) {
  const preset = TIMES[options.time ?? 'day'];
  if (!preset) throw new Error(`time: ${Object.keys(TIMES).join(', ')}`);
  const o = { sea: true, rain: 0, snow: 0, stars: 0, hills: 0, ground: '#76815a', wind: [3, -2], lightning: [], seed: 7, samples: 12, shutter: 0.5, ...preset, ...Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined)) };
  const rnd = random(o.seed);
  const [side, height] = o.sun.map((degrees) => (degrees * Math.PI) / 180);
  const sun = new THREE.Vector3(Math.sin(side) * Math.cos(height), Math.sin(height), -Math.cos(side) * Math.cos(height));
  const wind = new THREE.Vector2(...o.wind);

  /* The waves: long ones roughly with the wind, short ones from everywhere. Their speed follows from their length. */
  const heading = Math.atan2(o.wind[1], o.wind[0]);
  const longest = Math.max(3, 9 * Math.sqrt(o.waves) + o.waves * 12);
  const waves = Array.from({ length: WAVES }, (_, index) => {
    const length = longest * 0.72 ** index * (0.9 + rnd() * 0.2);
    const turn = heading + (rnd() - 0.5) * (0.7 + index * 0.13);
    const k = (2 * Math.PI) / length;
    return { x: Math.cos(turn) * k, z: Math.sin(turn) * k, k, size: 0.72 ** index, phase: rnd() * Math.PI * 2 };
  });
  const total = Math.sqrt(waves.reduce((sum, wave) => sum + wave.size ** 2, 0));
  for (const wave of waves) wave.size *= (o.waves * 0.5) / total;
  const steep = Math.min(0.85, 0.75 / waves.reduce((sum, wave) => sum + wave.size * wave.k, 0));

  const shared = {
    uSun: { value: sun }, uZenith: { value: linear(o.zenith) }, uHorizon: { value: linear(o.horizon) }, uGlow: { value: linear(o.glow) },
    uCloud: { value: linear(o.cloud) }, uShade: { value: linear(o.shade) }, uBolt: { value: new THREE.Vector3(0, 0, -1) }, uWind: { value: wind }, uTime: { value: 0 },
    uClouds: { value: o.clouds }, uStars: { value: o.stars }, uFlash: { value: 0 }, uSeed: { value: o.seed % 97 }, uDisc: { value: o.stars ? 6 : 30 * (1 - o.clouds * 0.6) }, uFog: { value: o.fog ** 2 * 0.02 + 0.00004 },
  };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.05, 20000);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(9000, 64, 40), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: shared,
    vertexShader: 'varying vec3 vWay; void main(){ vWay = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vWay; ${NOISE}${SKY} void main(){ gl_FragColor = vec4(skyColor(normalize(vWay), 6), 1.); }`,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);

  const light = new THREE.DirectionalLight(o.light, o.power);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.camera.near = 1; light.shadow.camera.far = 160;
  light.shadow.bias = -0.0004; light.shadow.normalBias = 0.03;
  const span = options.shadowSpan ?? 12;
  Object.assign(light.shadow.camera, { left: -span, right: span, top: span, bottom: -span });
  scene.add(light, light.target);
  const around = new THREE.HemisphereLight(linear(o.stars ? '#3a4f78' : o.zenith).lerp(linear(o.cloud), 0.5), linear(o.sea ? o.deep : o.ground), o.stars ? 1.1 : 0.9);
  scene.add(around);
  // Three's own fog, for everything that is added to the scene.
  const haze = linear(o.horizon);
  scene.fog = new THREE.FogExp2(haze, shared.uFog.value * 0.8);

  /* Land: flat and a little uneven near the camera, hills far away. */
  const n2 = (() => { const table = Float32Array.from({ length: 65536 }, rnd); const at = (x, z) => table[((x & 255) << 8) | (z & 255)]; return (x, z) => { const i = Math.floor(x), j = Math.floor(z); const s = (v) => v * v * (3 - 2 * v); const u = s(x - i), v = s(z - j); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; }; })();
  const layers = (x, z, count) => { let sum = 0, size = 0.5; for (let i = 0; i < count; i += 1) { sum += size * n2(x, z); [x, z] = [x * 1.6 - z * 1.2 + 11.3, x * 1.2 + z * 1.6 + 5.7]; size *= 0.5; } return sum; };
  const landHeight = (x, z) => {
    const far = Math.hypot(x, z);
    const rise = Math.min(1, Math.max(0, (far - 260) / 900));
    const ridge = 1 - Math.abs(layers(x / 520 + 3, z / 520 + 8, 6) * 2 - 1);
    return (o.sea ? -6 * (1 - rise) : (layers(x / 24, z / 24, 4) - 0.5) * 0.9) + rise * rise * (3 - 2 * rise) * o.hills * ridge ** 2 * 1.25;
  };
  const rings = (count, parts, reach, first) => {
    const places = [0, 0, 0]; const faces = [];
    for (let ring = 0; ring < count; ring += 1) { const radius = first * (reach / first) ** (ring / (count - 1)); for (let part = 0; part < parts; part += 1) { const a = ((part + (ring % 2) / 2) / parts) * Math.PI * 2; places.push(Math.cos(a) * radius, 0, Math.sin(a) * radius); } }
    for (let part = 0; part < parts; part += 1) faces.push(0, 1 + ((part + 1) % parts), 1 + part);
    for (let ring = 0; ring < count - 1; ring += 1) for (let part = 0; part < parts; part += 1) { const a = 1 + ring * parts + part, b = 1 + ring * parts + ((part + 1) % parts), c = a + parts, d = b + parts; faces.push(a, b, c, b, d, c); }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3)); geometry.setIndex(faces);
    return geometry;
  };
  if (!o.sea || o.hills > 0) {
    const geometry = rings(220, 300, 2600, 0.6);
    const place = geometry.attributes.position; const colors = new Float32Array(place.count * 3);
    const base = linear(o.ground); const rock = linear('#6a655e'); const white = linear('#eef3f8'); const c = new THREE.Color();
    for (let index = 0; index < place.count; index += 1) {
      const x = place.getX(index), z = place.getZ(index); const y = landHeight(x, z); place.setY(index, y);
      const spot = layers(x / 3.1, z / 3.1, 4); const lift = Math.min(1, Math.max(0, y / Math.max(o.hills, 1)));
      c.copy(base).multiplyScalar(0.72 + spot * 0.6).lerp(rock, Math.min(0.75, lift * 1.6 * (0.4 + spot)));
      if (o.hills > 250 || o.snow) c.lerp(white, Math.min(1, Math.max(0, (lift + spot * 0.3 - (o.snow ? 0.1 : 0.62)) * 5)));
      c.toArray(colors, index * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3)); geometry.computeVertexNormals();
    const soil = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    // Grain of the ground, drawn by the graphics card: tufts near the camera, rock faces on the hills.
    soil.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGround;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vGround;\n${NOISE}
        float bumps(vec3 p, float far){ float lift = smoothstep(4., 40., p.y); return fbm(p.xz * 9., 4) * .05 * exp(-far * .05) * ${o.snow ? '.25' : '1.'} + fbm(p.xz * .9, 4) * .16 * exp(-far * .012) + fbm(p.xz * .03 + p.y * .02, 6) * 26. * lift; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        float groundFar = length(vViewPosition);
        float tuft = mix(.5, fbm(vGround.xz * vec2(14., 14.), 4), exp(-groundFar * .03)); float patchy = fbm(vGround.xz * .35, 5); float wide = fbm(vGround.xz * .022, 5);
        diffuseColor.rgb *= ${o.snow ? '.9 + .14 * patchy' : 'mix(vec3(.62, .6, .5), vec3(1.22, 1.24, 1.1), clamp(tuft * .9 + (patchy - .5) * .7 + (wide - .5) * .8, 0., 1.))'};`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float e = .02 + groundFar * .002; float h0 = bumps(vGround, groundFar); vec3 tilt = vec3(h0 - bumps(vGround + vec3(e, 0., 0.), groundFar), 0., h0 - bumps(vGround + vec3(0., 0., e), groundFar)) / e;
        normal = normalize(normal + (viewMatrix * vec4(tilt, 0.)).xyz);`);
    };
    const land = new THREE.Mesh(geometry, soil);
    land.receiveShadow = true; scene.add(land);
  }

  let sea = null;
  if (o.sea) {
    sea = new THREE.Mesh(rings(420, 420, 8000, 0.25), new THREE.ShaderMaterial({
      vertexShader: SEA_VERTEX, fragmentShader: SEA_FRAGMENT,
      uniforms: { ...shared, uWave: { value: waves.map((wave) => new THREE.Vector4(wave.x, wave.z, wave.size, wave.phase)) }, uSteep: { value: steep }, uHeight: { value: o.waves }, uCentre: { value: new THREE.Vector3() }, uDeep: { value: linear(o.deep) }, uScatter: { value: linear(o.scatter) }, uLight: { value: linear(o.light).multiplyScalar(o.power) } },
    }));
    sea.frustumCulled = false; scene.add(sea);
  }

  /* Rain and snow fall through a box that goes along with the camera; each drop's place follows from the time alone. */
  const falling = (amount, kind) => {
    const count = Math.round(amount * (kind === 'rain' ? 16000 : 16000)); const box = kind === 'rain' ? [34, 22, 34] : [26, 16, 26];
    const geometry = new THREE.InstancedBufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, rnd), 4)); geometry.instanceCount = count;
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, uBox: { value: new THREE.Vector3(...box) } },
      vertexShader: `attribute vec4 aSeed; uniform vec3 uBox; uniform vec2 uWind; uniform float uTime; varying vec2 vPart; varying float vFade; varying vec3 vWay;
        void main(){ vec3 speed = ${kind === 'rain' ? 'vec3(uWind.x, -(8.5 + aSeed.w * 2.5), uWind.y)' : 'vec3(uWind.x * .35, -(.8 + aSeed.w * .7), uWind.y * .35)'};
          vec3 p = aSeed.xyz * uBox + speed * uTime; ${kind === 'snow' ? 'p.xz += vec2(sin(uTime * (1. + aSeed.w) + aSeed.x * 40.), cos(uTime * (.8 + aSeed.y) + aSeed.z * 40.)) * .25;' : ''}
          p = mod(p - cameraPosition, uBox) - uBox * .5 + cameraPosition;
          vec3 to = cameraPosition - p; float far = length(to); vec3 along = ${kind === 'rain' ? 'normalize(speed)' : 'normalize(cross(to, vec3(1., 0., 0.)))'}; vec3 across = normalize(cross(along, to));
          float wide = ${kind === 'rain' ? '.0022 + far * .0006' : '.016 + aSeed.w * .02 + far * .0009'}; float tall = ${kind === 'rain' ? '.22 + aSeed.w * .2' : 'wide * 2.'};
          vPart = position.xy; vFade = smoothstep(1.5, 4., far) * smoothstep(uBox.x * .5, uBox.x * .3, far); vec3 at = p + across * position.x * wide + along * position.y * tall; vWay = at - cameraPosition;
          gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); }`,
      fragmentShader: `varying vec2 vPart; varying float vFade; varying vec3 vWay; ${NOISE}${SKY} void main(){
        float a = ${kind === 'rain' ? '(1. - vPart.x * vPart.x) * sin(vPart.y * 3.14159) * .62' : 'smoothstep(1., .25, length(vec2(vPart.x, vPart.y * 2. - 1.))) * .9'};
        vec3 c = clearSky(normalize(vec3(-vWay.x, abs(vWay.y) + .35, -vWay.z))) * ${kind === 'rain' ? '1.9' : '1.9'} + uGlow * pow(max(dot(normalize(vWay), uSun), 0.), 8.) * .6 + vec3(.75, .82, 1.) * uFlash * .5; gl_FragColor = vec4(c, a * vFade); }`,
    }));
    mesh.frustumCulled = false; mesh.renderOrder = 10; scene.add(mesh);
  };
  if (o.rain > 0) falling(o.rain, 'rain');
  if (o.snow > 0) falling(o.snow, 'snow');

  /** Height of the water (or the land) at a place. The water also moves sideways, so the place is searched in a few steps. */
  const surface = (x, z, time) => {
    if (!o.sea) return landHeight(x, z);
    let [px, pz] = [x, z]; let y = 0;
    for (let step = 0; step < 4; step += 1) { let dx = 0, dz = 0; y = 0; for (const w of waves) { const f = w.x * px + w.z * pz - Math.sqrt(GRAVITY * w.k) * time + w.phase; dx -= (w.x / w.k) * w.size * steep * Math.sin(f); dz -= (w.z / w.k) * w.size * steep * Math.sin(f); y += w.size * Math.cos(f); } px = x - dx; pz = z - dz; }
    return y;
  };
  const up = new THREE.Vector3(0, 1, 0);
  /** Lets a thing ride on the water: height and tilt. size: its length in metres, turn: where its bow points (radians). */
  const float = (thing, x, z, time, { size = 1, turn = 0, sink = 0 } = {}) => {
    const r = size / 2; const [e, w, s, n] = [surface(x + r, z, time), surface(x - r, z, time), surface(x, z + r, time), surface(x, z - r, time)];
    const normal = new THREE.Vector3((w - e) / size, 1, (n - s) / size).normalize();
    thing.position.set(x, (e + w + s + n) / 4 - sink, z);
    thing.quaternion.setFromUnitVectors(up, normal).multiply(new THREE.Quaternion().setFromAxisAngle(up, turn));
  };

  const view = { target: new THREE.Vector3(0, 1, 0), focus: 10, blur: 0 };
  const look = (eye, target, { fov = 35, focus = 'target', blur = 0, roll = 0 } = {}) => {
    camera.position.set(...eye); view.target.set(...target); camera.up.set(Math.sin(roll), Math.cos(roll), 0); camera.lookAt(view.target);
    view.fov = fov; view.blur = blur; view.focus = focus === 'target' ? camera.position.distanceTo(view.target) : focus;
  };
  look([0, 1.8, 9], [0, 1.2, 0]);

  const flashAt = (time) => o.lightning.reduce((sum, at, index) => {
    const since = time - at; if (since < 0 || since > 0.9) return sum;
    shared.uBolt.value.set(...(() => { const a = (rndOf(o.seed + index * 13) - 0.5) * 0.9; return [Math.sin(a), rndOf(o.seed + index * 29) * 10 + 1, -Math.cos(a)]; })());
    return sum + Math.exp(-since * 9) + 0.75 * (since > 0.16 ? Math.exp(-(since - 0.16) * 11) : 0);
  }, 0);

  /* The film: several pictures, each a moment later and from another spot on the lens, added up in linear light. */
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1); renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.autoClear = false;
  const target = (depth) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: depth, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
  const [one, sum, soft, soft2] = [target(true), target(false), target(false), target(false)];
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pass = (fragmentShader, uniforms, extra = {}) => { const screen = new THREE.Scene(); const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra })); mesh.frustumCulled = false; screen.add(mesh); return { uniforms, draw: (to) => { renderer.setRenderTarget(to); renderer.render(screen, flat); } }; };
  const add = pass('varying vec2 vUv; uniform sampler2D uMap; uniform float uShare; void main(){ gl_FragColor = vec4(min(texture2D(uMap, vUv).rgb, 40.) * uShare, 1.); }', { uMap: { value: one.texture }, uShare: { value: 1 } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
  const glowPass = pass('varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uStep; uniform float uFloor; void main(){ vec3 c = vec3(0.); float total = 0.; for (int i = -8; i <= 8; i++) { float w = exp(-float(i * i) / 26.); c += max(texture2D(uMap, vUv + uStep * float(i)).rgb - uFloor, 0.) * w; total += w; } gl_FragColor = vec4(min(c / total, 8.), 1.); }', { uMap: { value: null }, uStep: { value: new THREE.Vector2() }, uFloor: { value: 1 } });
  const develop = pass(`varying vec2 vUv; uniform sampler2D uMap, uSoft; uniform float uExposure, uGrain; ${NOISE}
    vec3 curve(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    void main(){ vec3 c = texture2D(uMap, vUv).rgb + texture2D(uSoft, vUv).rgb * .3; vec2 m = vUv - .5; c *= 1. - dot(m, m) * .55; c = curve(c * uExposure);
      c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); c += (hash21(gl_FragCoord.xy + uGrain * 91.7) - .5) * .022; gl_FragColor = vec4(c, 1.); }`, { uMap: { value: sum.texture }, uSoft: { value: soft.texture }, uExposure: { value: o.exposure }, uGrain: { value: 0 } });

  let surroundings = null;
  const reflections = () => { // what shiny things in the scene mirror
    const only = new THREE.Scene(); only.add(dome.clone()); const maker = new THREE.PMREMGenerator(renderer); surroundings = maker.fromScene(only, 0, 1, 10000).texture; scene.environment = surroundings; scene.environmentIntensity = 0.55; maker.dispose();
  };

  function film(st, t, pose = () => {}) {
    const [W, H] = [st.W ?? 1920, st.H ?? 1080]; const [w, h] = [Math.round(W * (st.dpr || 1)), Math.round(H * (st.dpr || 1))];
    if (canvas.width !== w || canvas.height !== h || !surroundings) { renderer.setSize(w, h, false); one.setSize(w, h); sum.setSize(w, h); for (const small of [soft, soft2]) small.setSize(Math.ceil(w / 4), Math.ceil(h / 4)); if (!surroundings) reflections(); }
    const count = Math.max(1, Math.round(o.samples)); const open = o.shutter / (st.meta?.fps ?? 30);
    renderer.setRenderTarget(sum); renderer.setClearColor(0x000000, 1); renderer.clear();
    add.uniforms.uShare.value = 1 / count;
    for (let index = 0; index < count; index += 1) {
      const time = t + ((index + 0.5) / count - 0.5) * open;
      shared.uTime.value = time; shared.uFlash.value = flashAt(time);
      pose(time);
      // A narrow picture would cut the scene off at the sides: the angle of view counts for the shorter side.
      camera.aspect = w / h; camera.fov = w >= h ? view.fov : (2 * Math.atan(Math.tan((view.fov * Math.PI) / 360) / Math.min(1, (w / h) * 1.25)) * 180) / Math.PI;
      if (view.blur > 0) { // another spot on the lens, looking at the same sharp point
        camera.updateMatrixWorld(); const [right, upward, back] = [0, 1, 2].map((axis) => new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, axis)); const sharp = camera.position.clone().addScaledVector(back, -view.focus);
        const r = Math.sqrt((index + 0.5) / count) * view.blur; const a = index * 2.39996; camera.position.addScaledVector(right, Math.cos(a) * r).addScaledVector(upward, Math.sin(a) * r); camera.lookAt(sharp);
      }
      camera.setViewOffset(w, h, halton(index + 1, 2) - 0.5, halton(index + 1, 3) - 0.5, w, h); camera.updateProjectionMatrix();
      dome.position.copy(camera.position); if (sea) sea.material.uniforms.uCentre.value.set(Math.round(camera.position.x * 4) / 4, 0, Math.round(camera.position.z * 4) / 4);
      light.target.position.set(view.target.x, 0, view.target.z); light.position.copy(light.target.position).addScaledVector(sun, 70); light.intensity = o.power; around.intensity = (o.stars ? 1.1 : 0.9) + shared.uFlash.value * 1.6;
      renderer.setRenderTarget(one); renderer.clear(); renderer.render(scene, camera);
      add.draw(sum);
    }
    camera.clearViewOffset();
    Object.assign(glowPass.uniforms.uMap, { value: sum.texture }); glowPass.uniforms.uFloor.value = 1 / o.exposure; glowPass.uniforms.uStep.value.set(2.2 / w, 0); glowPass.draw(soft2);
    glowPass.uniforms.uMap.value = soft2.texture; glowPass.uniforms.uFloor.value = 0; glowPass.uniforms.uStep.value.set(0, 4 / h); glowPass.draw(soft);
    develop.uniforms.uGrain.value = (Math.round(t * 60) % 50) + 1; develop.draw(null);
    st.ctx.drawImage(canvas, 0, 0, W, H);
  }
  /** Where a place in the scene is in the picture, for writing with st.drawText. */
  const project = (st, x, y, z) => { const p = new THREE.Vector3(x, y, z).project(camera); return { x: (p.x * 0.5 + 0.5) * (st.W ?? 1920), y: (0.5 - p.y * 0.5) * (st.H ?? 1080), visible: p.z < 1 }; };
  return { THREE, scene, camera, renderer, light, around, film, look, float, surface, project, settings: o };
}
const rndOf = (seed) => random(seed)();
