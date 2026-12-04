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
varying vec3 vScN;
#ifdef SC_MULTI
attribute vec3 scW;
varying vec3 vScW;
#endif`;
const VERT_BODY = `
  // (the surface's place on its body, in metres: the mesh's own size taken in, never where it stands)
  vScP = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
  vScN = normal;
#ifdef SC_MULTI
  vScW = scW;
#endif`;

const FRAG_HEAD = `
varying vec3 vScP;
varying vec3 vScN;
#ifdef SC_MULTI
varying vec3 vScW;
#endif
uniform float uScSize;
uniform float uScKind;
uniform float uScBump;
float scH;
float scRim;
float scAA; // (how soft an edge must be at this distance, in scale widths: no stair-steps, no sparkle)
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
        // a gentle dome with a soft ridge (keel) down the middle, its edge eased into the groove
        float edge = 1.0 - smoothstep(1.0 - scAA - 0.12, 1.0, e);
        return ((1.0 - e * e) * 0.8 + 0.25 * max(0.0, 1.0 - abs(d.x) / 0.16) * (1.0 - e)) * edge;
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
  return 1.0 - smoothstep(0.86 - scAA, 0.98, d) + (1.0 - d) * 0.2;
}
float scPebble(vec2 p) {
  vec2 c = floor(p), f = fract(p) - 0.5;
  float j = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453);
  float d = length(f + (j - 0.5) * 0.2) * 2.1;
  scRim = min(scRim, d);
  return max(0.0, 1.0 - d * d) * (1.0 - smoothstep(1.0 - scAA - 0.1, 1.0, d));
}
float scPlane(vec2 p, float kind) {
  if (kind < 0.5) return scOverlap(p);
  if (kind < 2.5) return scPebble(p);
  return scHex(p);
}
void scOne(vec3 P, vec3 N, float kind, float size) {
  scRim = 1.0;
  if (kind > 0.5 && kind < 1.5) {
    // belly plates: wide bands across the body, edges raised a little
    float f = fract(P.y / size);
    scRim = min(f, 1.0 - f) * 2.0;
    float soft = 0.1 + scAA * 0.5;
    scH = smoothstep(0.0, soft + 0.06, f) * (1.0 - smoothstep(1.0 - soft, 1.0, f)) * 0.95;
    return;
  }
  vec3 w = pow(abs(N), vec3(4.0));
  w /= (w.x + w.y + w.z + 1e-4);
  vec3 q = P / size;
  float r = 1.0, h = 0.0;
  scRim = 1.0; h += w.x * scPlane(q.zy, kind); r = min(r, mix(1.0, scRim, w.x * 2.0));
  scRim = 1.0; h += w.z * scPlane(q.xy, kind); r = min(r, mix(1.0, scRim, w.z * 2.0));
  scRim = 1.0; h += w.y * scPlane(q.xz, kind); r = min(r, mix(1.0, scRim, w.y * 2.0));
  scH = h; scRim = r;
}
// one kind of scale, or (a sculpted body) each part its own: back scales, belly plates, fine wing skin,
// none on horns and claws
void scDo(vec3 P, vec3 N) {
#ifdef SC_MULTI
  float h = 0.0, r = 0.0, tot = 0.0;
  if (vScW.x > 0.01) { scOne(P, N, 0.0, uScSize); h += vScW.x * scH; r += vScW.x * scRim; tot += vScW.x; }
  if (vScW.y > 0.01) { scOne(P, N, 1.0, uScSize * 2.6); h += vScW.y * scH; r += vScW.y * scRim; tot += vScW.y; }
  if (vScW.z > 0.01) { scOne(P, N, 2.0, uScSize * 0.8); h += vScW.z * scH * 0.45; r += vScW.z * scRim; tot += vScW.z; }
  scH = h + (1.0 - tot) * 0.5; scRim = r + (1.0 - tot);
#else
  scOne(P, N, uScKind, uScSize);
#endif
}`;

// (after the colour: the grooves between scales darker, the ridges a touch lighter)
const FRAG_COLOR = `
#include <color_fragment>
// (four looks a quarter of a pixel apart, averaged: the scales stay crisp up close and never sparkle)
vec3 scDx = dFdx(vScP) * 0.3, scDy = dFdy(vScP) * 0.3, scNn = normalize(vScN);
scAA = clamp(length(fwidth(vScP)) / uScSize * 2.0, 0.04, 0.6);
float scSum = 0.0, scRimSum = 0.0;
scDo(vScP + scDx + scDy, scNn); scSum += scH; scRimSum += scRim;
scDo(vScP - scDx + scDy, scNn); scSum += scH; scRimSum += scRim;
scDo(vScP + scDx - scDy, scNn); scSum += scH; scRimSum += scRim;
scDo(vScP - scDx - scDy, scNn); scSum += scH; scRimSum += scRim;
scH = scSum * 0.25; scRim = scRimSum * 0.25;
float scSeen = clamp(1.7 - length(fwidth(vScP)) / uScSize * 4.5, 0.0, 1.0); // (smaller than a pixel: gone)
diffuseColor.rgb *= mix(1.0, 0.84 + 0.18 * smoothstep(0.0, 0.6, scH) + 0.03 * smoothstep(0.75, 1.0, scH), scSeen);`;
// (after the normal maps: each scale bends the light like a raised plate)
const FRAG_NORMAL = `
#include <normal_fragment_maps>
{
  float hh = scH * uScBump * uScSize * scSeen;
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  // (the jump where one scale's edge meets the next is clipped, so edges catch the light without sparkling)
  float lim = 0.5 * max(length(sx), length(sy));
  vec3 grad = sign(det) * (clamp(dFdx(hh), -lim, lim) * r1 + clamp(dFdy(hh), -lim, lim) * r2);
  normal = normalize(abs(det) * normal - grad);
}
roughnessFactor = clamp(roughnessFactor - 0.06 * smoothstep(0.4, 1.0, scH) * scSeen, 0.04, 1.0);`;

// Give `mat` a coat of scales. `size`: one scale's width in metres; `bump`: how raised they look.
// Returns the same material.
// (`multi`: the mesh carries an `scW` attribute, how much of each kind every point has)
export function scaled(mat, kind = 'back', size = 0.012, bump = 0.6, multi = false) {
  if (mat.userData.scales) { const u = mat.userData.scales; u.uScKind.value = SCALE_KIND[kind] ?? 0; u.uScSize.value = size; u.uScBump.value = bump; return mat; }
  const u = { uScSize: { value: size }, uScKind: { value: SCALE_KIND[kind] ?? 0 }, uScBump: { value: bump } };
  mat.userData.scales = u;
  if (multi) mat.defines = { ...(mat.defines || {}), SC_MULTI: '' };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${VERT_HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>${VERT_BODY}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${FRAG_HEAD}`)
      .replace('#include <color_fragment>', FRAG_COLOR).replace('#include <normal_fragment_maps>', FRAG_NORMAL);
  };
  const key = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => `dscale${multi ? 'm' : ''}${key ? `|${key()}` : ''}`;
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
