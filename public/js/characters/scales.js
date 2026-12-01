// Dragon scales, drawn by the light itself (no pictures to load): any MeshStandardMaterial can be given
// a coat of scales that shades and catches the light like real ones. The pattern is worked out from the
// surface's own place on the body (in metres), seen from three sides at once, so it never stretches
// along a long arm or tail, stays put while the body moves, and fades out where it would be smaller
// than a pixel (no shimmer far away). One shader for every kind, built once.
//   back:   overlapping diamond scales with a ridge down each, the rows below tucked under
//   belly:  wide plates across the body (throat, chest, belly, under the tail)
//   fine:   tiny pebbles (round the eyes and mouth, palms, wing skin)
//   shield: hexagon plates (backs of the hands, tops of the feet, brows, snout)
import * as THREE from 'three';

export const SCALE_KIND = { back: 0, belly: 1, fine: 2, shield: 3 };

const VERT_HEAD = `
varying vec3 vScP;
varying vec3 vScN;`;
const VERT_BODY = `
  // (the surface's place on its body, in metres: the mesh's own size taken in, never where it stands)
  vScP = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
  vScN = normal;`;

const FRAG_HEAD = `
varying vec3 vScP;
varying vec3 vScN;
uniform float uScSize;
uniform float uScKind;
uniform float uScBump;
float scH;
float scRim;
// overlapping scales pointing down; the row above lies on top, so test it first
float scOverlap(vec2 p) {
  p.y *= 1.3;
  float r = floor(p.y);
  for (int k = 1; k >= 0; k--) {
    float row = r + float(k);
    float off = mod(row, 2.0) * 0.5;
    float cx = floor(p.x - off) + 0.5 + off;
    for (int i = -1; i <= 1; i++) {
      vec2 d = vec2(p.x - (cx + float(i)), p.y - (row + 0.5));
      float e = length(vec2(d.x / 0.6, d.y / (d.y < 0.0 ? 1.08 : 0.58)));
      if (e < 1.0) {
        scRim = min(scRim, e);
        // a dome with a ridge (keel) down the middle
        return sqrt(1.0 - e * e) * 0.75 + 0.35 * max(0.0, 1.0 - abs(d.x) / 0.1) * (1.0 - e);
      }
    }
  }
  scRim = min(scRim, 1.0);
  return 0.0;
}
float scHex(vec2 p) {
  vec2 s = vec2(1.0, 1.7320508);
  vec2 a = mod(p, s) - s * 0.5, b = mod(p - s * 0.5, s) - s * 0.5;
  vec2 g = dot(a, a) < dot(b, b) ? a : b;
  vec2 q = abs(g);
  float d = max(dot(q, normalize(s)), q.x) * 2.0; // 0 middle, 1 edge
  scRim = min(scRim, d);
  return 1.0 - smoothstep(0.78, 0.98, d) + (1.0 - d) * 0.25;
}
float scPebble(vec2 p) {
  vec2 c = floor(p), f = fract(p) - 0.5;
  float j = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453);
  float d = length(f + (j - 0.5) * 0.2) * 2.1;
  scRim = min(scRim, d);
  return max(0.0, 1.0 - d * d);
}
float scPlane(vec2 p) {
  if (uScKind < 0.5) return scOverlap(p);
  if (uScKind < 2.5) return scPebble(p);
  return scHex(p);
}
void scDo(vec3 P, vec3 N) {
  scRim = 1.0;
  if (uScKind > 0.5 && uScKind < 1.5) {
    // belly plates: wide bands across the body, edges raised a little
    float f = fract(P.y / uScSize);
    scRim = min(f, 1.0 - f) * 2.0;
    scH = smoothstep(0.0, 0.14, f) * (1.0 - smoothstep(0.82, 1.0, f)) * 0.9 + 0.1 * scPebble(P.xz / uScSize * 7.0);
    return;
  }
  vec3 w = pow(abs(N), vec3(4.0));
  w /= (w.x + w.y + w.z + 1e-4);
  vec3 q = P / uScSize;
  float r = 1.0, h = 0.0;
  scRim = 1.0; h += w.x * scPlane(q.zy); r = min(r, mix(1.0, scRim, w.x * 2.0));
  scRim = 1.0; h += w.z * scPlane(q.xy); r = min(r, mix(1.0, scRim, w.z * 2.0));
  scRim = 1.0; h += w.y * scPlane(q.xz); r = min(r, mix(1.0, scRim, w.y * 2.0));
  scH = h; scRim = r;
}`;

// (after the colour: the grooves between scales darker, the ridges a touch lighter)
const FRAG_COLOR = `
#include <color_fragment>
scDo(vScP, normalize(vScN));
float scSeen = clamp(1.6 - length(fwidth(vScP)) / uScSize * 6.5, 0.0, 1.0); // (smaller than a pixel: gone)
diffuseColor.rgb *= mix(1.0, 0.7 + 0.32 * smoothstep(0.0, 0.5, scH) + 0.08 * smoothstep(0.75, 1.0, scH), scSeen);`;
// (after the normal maps: each scale bends the light like a raised plate)
const FRAG_NORMAL = `
#include <normal_fragment_maps>
{
  float hh = scH * uScBump * uScSize * scSeen;
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 grad = sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2);
  normal = normalize(abs(det) * normal - grad);
}
roughnessFactor = clamp(roughnessFactor - 0.12 * smoothstep(0.4, 1.0, scH) * scSeen, 0.04, 1.0);`;

// Give `mat` a coat of scales. `size`: one scale's width in metres; `bump`: how raised they look.
// Returns the same material.
export function scaled(mat, kind = 'back', size = 0.012, bump = 0.6) {
  if (mat.userData.scales) { const u = mat.userData.scales; u.uScKind.value = SCALE_KIND[kind] ?? 0; u.uScSize.value = size; u.uScBump.value = bump; return mat; }
  const u = { uScSize: { value: size }, uScKind: { value: SCALE_KIND[kind] ?? 0 }, uScBump: { value: bump } };
  mat.userData.scales = u;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${VERT_HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>${VERT_BODY}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${FRAG_HEAD}`)
      .replace('#include <color_fragment>', FRAG_COLOR).replace('#include <normal_fragment_maps>', FRAG_NORMAL);
  };
  const key = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => `dscale${key ? `|${key()}` : ''}`;
  mat.needsUpdate = true;
  return mat;
}

// A material with scales, made once per look and shared (bodies of the same look share it)
const cache = new Map();
export function scaleMat(color, kind = 'back', size = 0.012, { rough = 0.5, metal = 0.12, bump = 0.6, emissive = null, ei = 0 } = {}) {
  const k = `${color}|${kind}|${size}|${rough}|${metal}|${bump}|${emissive}|${ei}`;
  if (!cache.has(k)) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    if (emissive) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = ei; }
    cache.set(k, scaled(m, kind, size, bump));
  }
  return cache.get(k);
}
