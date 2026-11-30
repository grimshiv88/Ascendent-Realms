// The sky: a gradient dome with the sun, the moon and the stars, also used to light reflective
// surfaces. It follows the hour: blue by day, warm along the horizon at dawn and dusk, dark and
// starry at night.
import * as THREE from 'three';
import { GLOW_POWER } from './atmosphere.js';

export const HORIZON = new THREE.Color('#c9d6dc');

function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color('#3f74b8') },
      mid: { value: new THREE.Color('#8fb4da') },
      horizon: { value: HORIZON.clone() },
      ground: { value: new THREE.Color('#8a9688') },
      sun: { value: new THREE.Vector3(0, 1, 0) },
      sunColor: { value: new THREE.Color('#ffd999') },
      glow: { value: new THREE.Color(0) },   // the haze's glow toward the light (the same one the fog has)
      light: { value: new THREE.Vector3(0, 1, 0) }, // the sun by day, the moon by night
      night: { value: 0 },                   // 0 by day, 1 in the dead of night
      phase: { value: 0 },                   // the moon: 0 new, 0.5 full
      time: { value: 0 },
      cloud: { value: 0 },                   // the weather: how much of the sky the clouds cover (0 to 1)...
      murk: { value: 0 },                    // ...how far the sky is hidden altogether (thick fog, a sandstorm, a blizzard)...
      veil: { value: new THREE.Color(0) },   // ...and the colour of it all
      flash: { value: 0 },                   // lightning
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `
      uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 ground; uniform vec3 sun;
      uniform vec3 sunColor; uniform vec3 glow; uniform vec3 light; uniform float night; uniform float phase; uniform float time;
      uniform float cloud; uniform float murk; uniform vec3 veil; uniform float flash;
      varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float puff(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(vec3(i, 3.0)), hash(vec3(i + vec2(1.0, 0.0), 3.0)), f.x), mix(hash(vec3(i + vec2(0.0, 1.0), 3.0)), hash(vec3(i + vec2(1.0, 1.0), 3.0)), f.x), f.y);
      }
      void main() {
        vec3 d = normalize(vDir);
        float y = d.y;
        vec3 c = y > 0.0
          ? mix(mix(horizon, mid, smoothstep(0.0, 0.18, y)), top, smoothstep(0.18, 0.8, y))
          : mix(horizon, ground, smoothstep(0.0, -0.2, y));
        // the haze glows toward the light: on the horizon exactly as the fog on the far land does
        c += glow * pow(max(dot(d, light), 0.0), ${GLOW_POWER.toFixed(1)}) * mix(1.0, 0.3, smoothstep(0.0, 0.6, abs(y)));
        // the weather's clouds: a few drifting banks at first, closing over until the whole sky is
        // grey; the sun, moon and stars only show through the gaps
        float cover = murk;
        if (cloud > 0.0) {
          vec2 q = d.xz / (max(y, 0.0) + 0.22) * 1.6 + time * 0.012;
          float banks = puff(q) * 0.65 + puff(q * 2.7 + 9.0) * 0.35;
          cover = max(cover, smoothstep(1.02 - cloud * 1.25, 1.22 - cloud * 1.2, banks + (1.0 - smoothstep(0.0, 0.25, y)) * cloud * 0.5));
          c = mix(c, veil * (0.8 + 0.4 * banks), cover);
        } else if (cover > 0.0) c = mix(c, veil, cover);
        c += vec3(0.75, 0.8, 1.0) * flash * (0.5 + 0.5 * cover);
        float open = 1.0 - cover;
        float s = max(dot(d, sun), 0.0);
        c += sunColor * (smoothstep(0.99975, 0.99992, s) * 6.0 + pow(s, 1500.0) * 1.2 + pow(s, 80.0) * 0.12) * (1.0 - night) * open * open;
        if (night > 0.0 && y > -0.05 && open > 0.02) {
          // stars: the sky is cut into small cells, and a few of them hold a star
          vec3 q = d * 190.0, cell = floor(q);
          float h = hash(cell);
          float star = step(0.992, h) * smoothstep(0.42, 0.05, length(fract(q) - 0.5));
          star *= 0.55 + 0.45 * sin(time * (1.5 + h * 40.0) + h * 300.0);
          c += vec3(0.9, 0.95, 1.0) * star * (0.4 + fract(h * 77.0) * 1.4) * night * smoothstep(-0.05, 0.25, y) * open;
          // the moon, opposite the sun, waxing and waning over the days
          vec3 m = -sun;
          float md = dot(d, m);
          if (md > 0.99) {
            vec3 mx = normalize(cross(vec3(0.0, 1.0, 0.0), m)), my = cross(m, mx);
            vec2 p = vec2(dot(d, mx), dot(d, my)) / 0.028; // (the disc is 0.028 of the sky across)
            float r = length(p);
            float edge = sqrt(max(1.0 - p.y * p.y, 0.0)) * cos(phase * 6.2832);
            float lit = smoothstep(-0.06, 0.06, phase < 0.5 ? p.x - edge : -edge - p.x);
            float disc = smoothstep(1.0, 0.94, r);
            float seas = 0.82 + 0.18 * hash(floor(vec3(p * 3.0, 1.0)));
            c = mix(c, vec3(0.92, 0.95, 1.0) * seas * (0.06 + 1.05 * lit), disc * night * open);
            c += vec3(0.5, 0.6, 0.8) * pow(md, 900.0) * 0.25 * night * open;
          }
        }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

const DAY = { top: new THREE.Color('#3f74b8'), mid: new THREE.Color('#8fb4da'), horizon: HORIZON.clone(), ground: new THREE.Color('#8a9688') };
const NIGHT = { top: new THREE.Color('#050a18'), mid: new THREE.Color('#16244a'), horizon: new THREE.Color('#33466e'), ground: new THREE.Color('#1a2130') }; // (light enough to see the land by)
// (dawn and dusk: a deep blue overhead, rose above the horizon, orange along it)
const WARM = { top: new THREE.Color('#2f4f8f'), mid: new THREE.Color('#c58f96'), horizon: new THREE.Color('#f0a060'), ground: new THREE.Color('#5a5048') };
const SUN_HIGH = new THREE.Color('#ffd999'), SUN_LOW = new THREE.Color('#ff7a30');

export function createSky(scene, renderer) {
  const mat = skyMaterial();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
  dome.scale.setScalar(30000);
  dome.frustumCulled = false;
  dome.renderOrder = -1;
  scene.add(dome);

  // Reflections and soft fill light come from the same sky, taken again as the light changes
  const envScene = new THREE.Scene();
  const envDome = new THREE.Mesh(dome.geometry, mat);
  envDome.scale.setScalar(100);
  envScene.add(envDome);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let env = null, envAt = null;
  function takeEnv(daylight, warm, cloud) {
    if (envAt && Math.abs(envAt.daylight - daylight) < 0.1 && Math.abs(envAt.warm - warm) < 0.2 && Math.abs(envAt.cloud - cloud) < 0.25) return;
    envAt = { daylight, warm, cloud };
    env?.dispose();
    env = pmrem.fromScene(envScene, 0.02);
  }

  // `daylight` 0 at night to 1 by day, `warm` 0 to 1 as the sun nears the horizon; `sun` the way
  // to the sun, `light` to whichever of sun and moon is up, `glow` the haze's glow toward it.
  // `air` is the weather's look (weatherfx.js): its clouds, how far it hides the sky, their colour.
  // Returns the colour of the horizon (the fog takes it).
  const far = new THREE.Color();
  function setTime({ daylight, warm, sun, light, glow, day, air }) {
    const u = mat.uniforms;
    for (const k of ['top', 'mid', 'horizon', 'ground']) u[k].value.copy(NIGHT[k]).lerp(DAY[k], daylight).lerp(WARM[k], warm * (k === 'top' ? 0.5 : 0.8));
    u.sun.value.copy(sun);
    u.light.value.copy(light);
    u.glow.value.copy(glow);
    u.sunColor.value.copy(SUN_HIGH).lerp(SUN_LOW, warm);
    u.night.value = 1 - Math.min(1, daylight * 2);
    u.phase.value = ((day + 3) % 8) / 8; // (a new moon every 8 days; Day 1 opens on a full one)
    const cover = Math.max(air.cloud, air.murk);
    u.cloud.value = air.cloud;
    u.murk.value = air.murk;
    u.veil.value.copy(air.veil);
    takeEnv(daylight, warm, cover);
    return far.copy(u.horizon.value).lerp(air.veil, cover);
  }

  return {
    setTime,
    get env() { return env.texture; },
    follow(camera, t, flash = 0) { dome.position.copy(camera.position); mat.uniforms.time.value = t; mat.uniforms.flash.value = flash; },
    setVisible(v) { dome.visible = v; },
    dispose() { env?.dispose(); pmrem.dispose(); dome.geometry.dispose(); mat.dispose(); },
  };
}
