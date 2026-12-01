// The dragon's body (design: "Dragon Race Design" doc, 2026-12-01), shared by every dragon in the
// game: the wild dragons and wyverns at their lairs, the ones you raise and fly, and a Dragonewt
// player's own dragon form. Built from smooth shapes at real size (metres), with real scales
// (characters/scales.js): overlapping back scales, wide belly plates, hexagon shields on the feet and
// brows, fine pebbled wing skin. Standing on the ground at y = 0, nose along +z.
//
// The parts are laid out the way world/beasts.js animateBeast moves them:
//   { beast, body, neck[], neckBase, head, jaw, mouth, tail[], wings[{ g, side, fold }], legs[{ hip, knee, front, side }], y0, L }
import * as THREE from 'three';
import { scaleMat } from './scales.js';

const UP = new THREE.Vector3(0, 1, 0);
const plain = new Map();
function mat(color, o = {}) {
  const k = `${color}|${JSON.stringify(o)}`;
  if (!plain.has(k)) plain.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o }));
  return plain.get(k);
}
function put(geo, m, parent, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  parent.add(o);
  return o;
}
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// A smooth body part lying along +z from 0 to `len`: `prof(k)` gives [half-width, half-height, lift] at
// k = 0..1 along it. Rounded shut at both ends. (Torsos, necks, tails, jaws.)
function loft(len, prof, rings = 24, around = 20) {
  const pos = [], idx = [];
  for (let i = 0; i <= rings; i++) {
    const k = i / rings;
    const [w, h, lift = 0] = prof(k);
    for (let j = 0; j <= around; j++) {
      const a = (j / around) * Math.PI * 2;
      pos.push(Math.sin(a) * w, lift + Math.cos(a) * h, k * len);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < around; j++) {
      const a = i * (around + 1) + j, b = a + around + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// (a round end: the radius closes like a quarter circle over the first/last `e` of the length)
const capped = (k, e0 = 0.08, e1 = 0.08) => Math.sqrt(Math.max(0.0004, Math.min(1, k / e0, (1 - k) / e1) * (2 - Math.min(1, k / e0, (1 - k) / e1))));

// A curved, tapering horn or claw: from its root along `dir`, bending by `bend` radians toward `curl`
// over its length, `r` thick at the root.
export function hornGeo(len, r, bend, { tip = 0.06, seg = 10, around = 8 } = {}) {
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, a = bend * t;
    // (an arc in the y-z plane: up from the root, curling back toward -z)
    const R = bend ? len / bend : 0;
    pts.push(bend ? new THREE.Vector3(0, R * Math.sin(a), -R * (1 - Math.cos(a))) : new THREE.Vector3(0, len * t, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, seg * 2, 1, around, false);
  const p = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  const rings = seg * 2;
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    curve.getPointAt(t, c);
    const rad = r * (tip + (1 - tip) * (1 - t) ** 0.9);
    for (let j = 0; j <= around; j++) {
      const n = i * (around + 1) + j;
      v.fromBufferAttribute(p, n).sub(c).setLength(rad).add(c);
      p.setXYZ(n, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}
// a horn put on `parent` at (x, y, z), pointing along (rx, ry) and bending back
function hornAt(parent, m, len, r, bend, x, y, z, rx, rz, ry = 0) {
  const o = put(hornGeo(len, r, bend), m, parent, x, y, z);
  o.rotation.set(rx, ry, rz);
  return o;
}

// ---------- the head ----------
// The skull: a long wedge, flat on top, wide at the cheeks, narrowing to a blunt snout, with heavy brows
// over the eyes and a nose shield. `hs` = the head's size unit (the skull is about 2.5 hs long).
function skullGeo(hs, snout = 1) {
  const g = new THREE.SphereGeometry(1, 40, 28).rotateX(Math.PI / 2); // (poles front and back)
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const f = (z + 1) / 2; // 0 the back of the skull, 1 the tip of the snout
    const wid = f < 0.3 ? 0.6 + f * 0.45 : 0.735 - (f - 0.3) * 0.56;
    const hgt = f < 0.34 ? 0.6 : 0.6 - (f - 0.34) * 0.43;
    let X = x * wid, Y = y * hgt * (y > 0 ? 0.88 : 0.5);
    // the brows: a ridge over each eye; the nose shield: a low ridge down the snout
    Y += Math.exp(-((f - 0.4) ** 2) / 0.006) * Math.max(0, y) * smooth(0.25, 0.75, Math.abs(x)) * 0.2;
    Y += Math.exp(-((f - 0.86) ** 2) / 0.004) * Math.max(0, y) * (1 - smooth(0, 0.5, Math.abs(x))) * 0.08;
    // the cheeks flare out under the eyes
    X += Math.sign(x) * Math.exp(-((f - 0.3) ** 2) / 0.01) * Math.max(0, -y + 0.2) * 0.12;
    p.setXYZ(i, X * hs, Y * hs, (-0.5 + f * (1.5 + 1.1 * snout)) * hs);
  }
  g.computeVertexNormals();
  return g;
}
// the lower jaw: long and narrow, hinged at the back of the cheeks
function jawGeo(hs, snout = 1) {
  const L = (1.95 + 1.0 * snout) * hs;
  return loft(L, (k) => {
    const c = capped(k, 0.12, 0.06);
    return [hs * (0.5 - k * 0.24) * c, hs * (0.2 - k * 0.08) * c, -hs * 0.05 * k];
  }, 18, 14);
}

function buildHead(o) {
  const { hs, skin, horn, tip, eye, horns = 2, snout = 1, frill = false, crown = false, teeth = '#efe8d6' } = o;
  const head = new THREE.Group();
  const skull = put(skullGeo(hs, snout), skin, head);
  const front = (-0.5 + 1.5 + 1.1 * snout) * hs; // (the snout's tip)
  // the jaw, and the mouth (where breath comes from) at its front
  const jaw = new THREE.Group(); jaw.position.set(0, -hs * 0.14, -hs * 0.25); head.add(jaw);
  put(jawGeo(hs, snout), skin, jaw, 0, 0, 0);
  const mouth = new THREE.Object3D(); mouth.position.set(0, -hs * 0.12, front * 0.95); head.add(mouth);
  // teeth: a row along each side of the upper jaw, and smaller ones below (one draw each)
  const toothGeo = new THREE.ConeGeometry(hs * 0.028, hs * 0.12, 5).rotateX(Math.PI);
  const tm = mat(teeth, { roughness: 0.35 });
  const upper = new THREE.InstancedMesh(toothGeo, tm, 16), lower = new THREE.InstancedMesh(toothGeo, tm, 12);
  const q = new THREE.Object3D();
  let n = 0;
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
    const f = 0.42 + i * 0.07, z = (-0.5 + f * (1.5 + 1.1 * snout)) * hs;
    const w = (f < 0.3 ? 0.6 + f * 0.45 : 0.735 - (f - 0.3) * 0.56) * hs * 0.78;
    q.position.set(s * w, -hs * 0.2, z); q.scale.setScalar(i === 1 ? 1.7 : 1 - i * 0.04); q.rotation.set(0, 0, s * 0.1); q.updateMatrix();
    upper.setMatrixAt(n++, q.matrix);
  }
  n = 0;
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const k = 0.3 + i * 0.11, L = (1.95 + snout) * hs;
    q.position.set(s * hs * (0.5 - k * 0.24) * 0.8, hs * 0.18, k * L); q.scale.setScalar(i === 0 ? 1.3 : 0.85); q.rotation.set(Math.PI, 0, 0); q.updateMatrix();
    lower.setMatrixAt(n++, q.matrix);
  }
  upper.castShadow = lower.castShadow = false;
  head.add(upper); jaw.add(lower);
  // eyes set to the sides under the brows: a glowing iris and a slit pupil
  const eyeR = hs * 0.15;
  const pupilM = mat('#050505', { roughness: 0.2 });
  for (const s of [-1, 1]) {
    const e = put(new THREE.SphereGeometry(1, 14, 10), eye, head, s * hs * 0.5, hs * 0.2, hs * 0.55);
    e.scale.set(eyeR * 0.55, eyeR * 0.8, eyeR);
    const pu = put(new THREE.SphereGeometry(1, 8, 6), pupilM, e, s * 0.62, 0, 0.18);
    pu.scale.set(0.42, 0.85, 0.16);
    // nostrils on the nose shield
    const ns = put(new THREE.SphereGeometry(1, 8, 6), pupilM, head, s * hs * 0.17, hs * 0.1, front * 0.93);
    ns.scale.set(hs * 0.05, hs * 0.03, hs * 0.06); ns.rotation.z = s * 0.5;
  }
  // horns from behind the brows, sweeping back; more with age (brow horns, cheek spurs, a crown)
  const hornM = horn, tipM = tip || horn;
  const H = (len, r, bend, x, y, z, rx, rz, ry) => hornAt(head, hornM, len * hs, r * hs, bend, x * hs, y * hs, z * hs, rx, rz, ry);
  for (const s of [-1, 1]) {
    H(1.7, 0.17, 0.9, s * 0.36, 0.42, -0.25, -1.25, s * -0.32);
    if (horns >= 4) H(0.8, 0.09, 0.6, s * 0.48, 0.32, 0.2, -1.1, s * -0.75);
    if (horns >= 6) H(0.65, 0.07, 0.4, s * 0.58, -0.15, -0.05, -1.75, s * -1.2);
    if (horns >= 8) { H(1.1, 0.1, 1.1, s * 0.22, 0.5, -0.45, -0.85, s * -0.12); }
  }
  if (frill) {
    // a fan of thin spines behind each cheek, with skin between
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) hornAt(head, tipM, hs * (0.55 - i * 0.06), hs * 0.035, 0.3, s * hs * 0.5, hs * (0.1 - i * 0.12), -hs * 0.35, -1.5 - i * 0.18, s * -1.1);
  }
  if (crown) {
    // the oldest dragons: a mane of thin spines from the crown down the back of the head
    for (let i = 0; i < 7; i++) hornAt(head, tipM, hs * (0.6 - Math.abs(i - 3) * 0.06), hs * 0.04, 0.5, (i - 3) * hs * 0.09, hs * 0.45, -hs * 0.45, -1.9, (i - 3) * -0.12);
  }
  return { head, jaw, mouth, skull };
}

// ---------- the dragon ----------
// def: { len (nose to tail, m), wyvern?, colors: { scales, belly, wing, horn, spine, eye, tip? },
//        horns (2/4/6/8), frill?, crown?, spines (row count), tailTip ('spade'|'blade'|'fork'|'star'), young? }
export function buildDragonBody(def) {
  const L = def.len, C = def.colors, wyvern = !!def.wyvern, young = !!def.young;
  const skin = scaleMat(C.scales, 'back', L * 0.0095, { rough: 0.45, metal: 0.18, bump: 0.75 });
  const bellyM = scaleMat(C.belly, 'belly', L * 0.016, { rough: 0.6, metal: 0.05, bump: 0.55 });
  const shield = scaleMat(C.scales, 'shield', L * 0.011, { rough: 0.4, metal: 0.2, bump: 0.6 });
  const hornM = mat(C.horn, { roughness: 0.35, metalness: 0.1 });
  const spineM = mat(C.spine || C.horn, { roughness: 0.4 });
  const clawM = mat(C.tip || '#16110e', { roughness: 0.25, metalness: 0.2 });
  const eyeM = new THREE.MeshStandardMaterial({ color: C.eye, emissive: C.eye, emissiveIntensity: 2.2, roughness: 0.15 });
  const wingM = scaleMat(C.wing, 'fine', L * 0.006, { rough: 0.75, metal: 0, bump: 0.3 });
  if (!wingM.userData.ds) { wingM.side = THREE.DoubleSide; wingM.userData.ds = true; }

  const root = new THREE.Group();
  const y0 = L * (wyvern ? 0.15 : 0.165) * (young ? 1.1 : 1);
  const beast = new THREE.Group(); beast.position.y = y0; root.add(beast);
  // the body: deep at the chest, narrowing to the hips (from -bl to +bl along z)
  const bw = L * (wyvern ? 0.058 : 0.07), bh = L * (wyvern ? 0.062 : 0.074), bl = L * (wyvern ? 0.15 : 0.17);
  const body = put(loft(bl * 2.1, (k) => {
    const c = capped(k, 0.18, 0.2);
    const chest = 0.78 + 0.28 * Math.exp(-((k - 0.68) ** 2) / 0.05);
    return [bw * chest * c, bh * (0.82 + 0.2 * Math.exp(-((k - 0.62) ** 2) / 0.06)) * c, bh * 0.05 * Math.sin(k * Math.PI)];
  }, 28, 24), skin, beast, 0, 0, -bl * 1.05);
  // belly plates from the throat to the groin, a little lower and narrower
  put(loft(bl * 2.0, (k) => {
    const c = capped(k, 0.2, 0.2);
    const chest = 0.78 + 0.28 * Math.exp(-((k - 0.68) ** 2) / 0.05);
    return [bw * chest * 0.86 * c, bh * (0.8 + 0.2 * Math.exp(-((k - 0.62) ** 2) / 0.06)) * 0.86 * c, bh * 0.05 * Math.sin(k * Math.PI) - bh * 0.17];
  }, 24, 20), bellyM, beast, 0, 0, -bl * 1.0);

  // the neck: a chain of joints rising forward to the head
  const neck = [];
  const nSeg = wyvern ? 4 : 5, segL = L * (wyvern ? 0.046 : 0.052);
  let parent = new THREE.Group(); parent.position.set(0, bh * 0.38, bl * 0.9); beast.add(parent);
  const neckBase = parent;
  for (let i = 0; i < nSeg; i++) {
    const g = new THREE.Group();
    g.position.z = i === 0 ? 0 : segL;
    g.rotation.x = i < 2 ? -0.32 : 0.12;
    parent.add(g);
    const r0 = L * (wyvern ? 0.03 : 0.037) * (1 - i * 0.09), r1 = r0 * 0.91;
    put(loft(segL * 1.7, (k) => { const c = capped(k, 0.14, 0.14); const r = r0 + (r1 - r0) * k; return [r * c, r * 1.08 * c]; }, 12, 14), skin, g, 0, 0, -segL * 0.35);
    put(loft(segL * 1.5, (k) => { const c = capped(k, 0.2, 0.2); const r = (r0 + (r1 - r0) * k) * 0.86; return [r * c, r * 0.78 * c, -r * 0.32]; }, 10, 12), bellyM, g, 0, 0, -segL * 0.25);
    neck.push(g);
    parent = g;
  }
  // the head, with a jaw that opens, horns swept back and burning eyes
  const hs = L * (wyvern ? 0.036 : 0.04) * (young ? 1.35 : 1);
  const H = buildHead({ hs, skin, belly: bellyM, horn: hornM, tip: clawM, eye: eyeM, horns: def.horns ?? (wyvern ? 2 : 4), snout: young ? 0.75 : wyvern ? 1.1 : 1, frill: !!def.frill, crown: !!def.crown });
  const head = H.head; head.position.z = segL * 0.95; head.rotation.x = 0.25; parent.add(head);
  // brow shields over the eyes
  for (const s of [-1, 1]) { const b = put(new THREE.SphereGeometry(1, 12, 8), shield, head, s * hs * 0.42, hs * 0.36, hs * 0.5); b.scale.set(hs * 0.2, hs * 0.07, hs * 0.32); b.rotation.z = s * -0.25; }

  // spines down the back from the neck to the tail tip (tallest over the shoulders)
  const spineGeo = new THREE.ConeGeometry(1, 1, 6);
  const spike = (p, s, z, y, lean = -0.55) => { const c = put(spineGeo, spineM, p, 0, y, z); c.scale.set(s * 0.28, s, s * 0.6); c.rotation.x = lean; return c; };
  const nSp = def.spines ?? 9;
  if (nSp > 0) for (let i = 0; i < 7; i++) { const k = i / 6; spike(beast, L * 0.026 * (1.1 - Math.abs(k - 0.75) * 0.7), (k - 0.5) * bl * 1.7, bh * (0.95 + 0.08 * Math.sin(k * Math.PI))); }
  if (nSp > 0) neck.forEach((g, i) => spike(g, L * 0.017 * (1 - i * 0.08), segL * 0.4, L * 0.034 * (1 - i * 0.09)));

  // the tail, tapering, with belly plates beneath and its own tip
  const tail = [];
  parent = new THREE.Group(); parent.position.set(0, bh * 0.1, -bl * 0.95); parent.rotation.y = Math.PI; beast.add(parent);
  const tSeg = 9, tL = L * (wyvern ? 0.062 : 0.056);
  for (let i = 0; i < tSeg; i++) {
    const g = new THREE.Group();
    g.position.z = i === 0 ? 0 : tL;
    g.rotation.x = i === 0 ? 0.15 : 0.03;
    parent.add(g);
    const r0 = L * 0.045 * (1 - i / (tSeg + 0.6)), r1 = L * 0.045 * (1 - (i + 1) / (tSeg + 0.6));
    put(loft(tL * 1.6, (k) => { const c = capped(k, 0.12, 0.12); const r = r0 + (r1 - r0) * k; return [r * c, r * 0.95 * c]; }, 10, 12), skin, g, 0, 0, -tL * 0.3);
    if (nSp > 0 && i % 2 === 0) spike(g, L * 0.016 * (1 - i / tSeg), tL * 0.5, r0 * 0.9, 0.55);
    tail.push(g);
    parent = g;
  }
  const tipKind = def.tailTip || 'spade';
  if (tipKind === 'blade') {
    // frost: a long blade of ice
    const b = put(hornGeo(L * 0.07, L * 0.012, 0.2), mat('#dff4ff', { roughness: 0.1, emissive: '#6ad0ff', emissiveIntensity: 0.4, transparent: true, opacity: 0.9 }), parent, 0, 0, tL);
    b.rotation.x = Math.PI / 2;
  } else if (tipKind === 'fork') {
    // storm: two fins like a forked bolt
    for (const s of [-1, 1]) { const f = put(hornGeo(L * 0.05, L * 0.01, 0.6), spineM, parent, 0, 0, tL); f.rotation.set(Math.PI / 2, 0, s * 0.6); }
  } else {
    const spade = put(new THREE.ConeGeometry(L * 0.026, L * 0.055, 4), spineM, parent, 0, 0, tL + L * 0.022);
    spade.rotation.x = Math.PI / 2; spade.scale.set(1.5, 1, 0.28);
    if (tipKind === 'star') spade.material = mat('#f0e0ff', { emissive: '#b070ff', emissiveIntensity: 1.2 });
  }

  // the wings: an arm to the wrist, four fingers fanning back, the skin between them scalloped
  const wings = [];
  const S = L * (wyvern ? 0.62 : 0.56) * (young ? 0.75 : 1);
  for (const side of [1, -1]) {
    const g = new THREE.Group();
    g.position.set(side * bw * 0.65, bh * 0.62, wyvern ? bl * 0.5 : bl * 0.38);
    beast.add(g);
    const inner = new THREE.Group(); inner.scale.x = side; g.add(inner);
    const P = (x, back) => new THREE.Vector3(x * S, 0, -back * S);
    const elbow = P(0.2, -0.12), wrist = P(0.44, -0.03);
    const tips = [P(1, 0.08), P(0.84, 0.44), P(0.6, 0.64), P(0.34, 0.68)];
    const bone = (a, b, r0, r1, m = skin) => {
      const d = new THREE.Vector3().subVectors(b, a);
      const o = put(new THREE.CylinderGeometry(r1, r0, d.length(), 10), m, inner);
      o.position.copy(a).addScaledVector(d, 0.5);
      o.quaternion.setFromUnitVectors(UP, d.normalize());
      return o;
    };
    bone(P(0, 0), elbow, S * 0.045, S * 0.034);
    bone(elbow, wrist, S * 0.034, S * 0.026);
    for (const tp of tips) bone(wrist, tp, S * 0.017, S * 0.005);
    // the thumb claw at the wrist
    const th = put(hornGeo(S * 0.08, S * 0.014, 0.9), clawM, inner, wrist.x, wrist.y, wrist.z);
    th.rotation.set(Math.PI / 2 + 0.3, 0, 0);
    // the skin: from the shoulder out along the arm, tip to tip with a curve inward between, back to the body
    const sh = new THREE.Shape();
    const v2 = (v) => [v.x, -v.z]; // (the shape's y runs back along the body, flipped below)
    sh.moveTo(0, 0);
    sh.lineTo(...v2(elbow)); sh.lineTo(...v2(wrist)); sh.lineTo(...v2(tips[0]));
    for (let i = 1; i < tips.length; i++) {
      const a = tips[i - 1], b = tips[i];
      const mid = a.clone().add(b).multiplyScalar(0.5).lerp(wrist, 0.28);
      sh.quadraticCurveTo(...v2(mid), ...v2(b));
    }
    const body = P(0.02, 0.5);
    sh.quadraticCurveTo(...v2(tips[3].clone().lerp(body, 0.5).lerp(wrist, 0.25)), ...v2(body));
    sh.lineTo(0, 0);
    const memb = new THREE.Mesh(new THREE.ShapeGeometry(sh, 10), wingM);
    memb.rotation.x = -Math.PI / 2; // (lay the shape flat: its y runs back along the body)
    memb.castShadow = true;
    inner.add(memb);
    wings.push({ g, side });
  }

  // legs: four on a dragon (a wyvern stands on its two hind legs); thighs, shins, a raised heel on the
  // hind legs, and three clawed toes forward with a dewclaw behind
  const legs = [];
  const legL = y0 - bh * 0.35;
  const toeGeo = hornGeo(1, 0.16, 1.1); // (scaled per foot)
  for (const [z, front] of wyvern ? [[-bl * 0.32, false]] : [[bl * 0.58, true], [-bl * 0.5, false]]) {
    for (const side of [1, -1]) {
      const hip = new THREE.Group(); hip.position.set(side * bw * 0.78, -bh * 0.35, z); beast.add(hip);
      const thick = L * (front ? 0.025 : wyvern ? 0.034 : 0.032);
      const up = legL * (front ? 0.5 : 0.46), lo = legL * (front ? 0.48 : 0.36);
      // (the thigh starts up inside the body, so it grows out of it instead of hanging off it)
      const th = put(loft(up * 1.35, (k) => { const c = capped(k, 0.06, 0.12); const r = thick * (0.6 + 0.85 * Math.sin(Math.PI * Math.min(1, k * 1.2)) * (1 - k * 0.3)); return [r * 0.78 * c, r * c]; }, 14, 12), skin, hip, 0, up * 0.35, 0);
      th.rotation.x = Math.PI / 2;
      const knee = new THREE.Group(); knee.position.y = -up * 0.96; hip.add(knee);
      knee.rotation.x = front ? 0.2 : -0.3;
      put(loft(lo, (k) => { const c = capped(k, 0.15, 0.15); const r = thick * (0.78 - k * 0.2); return [r * 0.8 * c, r * c]; }, 8, 10), skin, knee).rotation.x = Math.PI / 2;
      let foot = new THREE.Group(); foot.position.y = -lo * 0.97; knee.add(foot);
      if (!front) {
        // the raised heel: a long foot bone angled down to the toes
        const meta = new THREE.Group(); meta.rotation.x = 0.55; foot.add(meta);
        put(loft(legL * 0.2, (k) => { const r = thick * 0.55 * capped(k, 0.2, 0.2); return [r * 0.8, r]; }, 6, 10), skin, meta).rotation.x = Math.PI / 2;
        const f2 = new THREE.Group(); f2.position.y = -legL * 0.19; f2.rotation.x = -0.55; meta.add(f2);
        foot = f2;
      }
      // a shield plate on top of the foot, then the toes and their claws
      const top = put(new THREE.SphereGeometry(1, 12, 8), shield, foot, 0, -thick * 0.15, thick * 0.35); top.scale.set(thick * 0.75, thick * 0.4, thick * 1.0);
      for (const a of [-0.38, 0, 0.38]) {
        const toe = put(loft(thick * 1.3, (k) => { const r = thick * 0.22 * capped(k, 0.2, 0.15); return [r, r * 0.85]; }, 6, 8), skin, foot, Math.sin(a) * thick * 0.6, -thick * 0.4, thick * 0.3);
        toe.rotation.y = a;
        const c = put(toeGeo, clawM, foot, Math.sin(a) * thick * 1.45, -thick * 0.42, thick * 0.3 + Math.cos(a) * thick * 1.25);
        c.scale.setScalar(thick * 0.75); c.rotation.set(Math.PI / 2 - 0.2, a, 0);
      }
      const dew = put(toeGeo, clawM, foot, 0, -thick * 0.25, -thick * 0.45); dew.scale.setScalar(thick * 0.45); dew.rotation.set(-Math.PI / 2 - 0.4, 0, 0);
      legs.push({ hip, knee, front, side });
    }
  }
  root.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });
  const B = { shape: wyvern ? 'wyvern' : 'dragon', beast, body, neck, neckBase, head, jaw: H.jaw, mouth: H.mouth, tail, wings, legs, y0, L, mats: { skin, belly: bellyM, wing: wingM, eye: eyeM } };
  root.userData.beast = B;
  root.userData.height = y0 + bh + L * 0.12;
  return root;
}
