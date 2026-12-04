// The warrior forms wild dragons take in the middle of a fight (data/dragons.mjs WARRIOR_FORMS): the
// body (the sculpted dragon humanoid in the form's own colours, at its own height), the pillar of its
// element it steps out of, and the ring a stomp or a clap sends across the ground. creatures.js runs
// the fight itself.
import * as THREE from 'three';
import { buildCharacter } from '../characters/model.js';
import { hornGeo } from '../characters/dragonform.js';

const HORNS = { 2: 'curled', 4: 'straight', 6: 'swept', 8: 'crown' };

// The warrior's body: standing at y = 0, facing +z. `userData.rig` is the usual humanoid rig.
export function buildWarrior(form) {
  const C = form.colors;
  const body = buildCharacter({
    race: 'dragonewt', form: 'humanoid', stage: 4,
    look: { skin: C.scales, eyes: C.eye, belly: C.belly, wing: C.wing, hornColor: C.horn, horns: HORNS[form.horns] || 'swept' },
  });
  const rig = body.userData.rig;
  // (its own height and build: a heavy Emberlord, a lean Rimeblade)
  const k = form.height / (body.userData.height || 2.9);
  body.scale.multiplyScalar(k);
  body.scale.x *= form.bulk; body.scale.z *= form.bulk;
  body.userData.height = form.height;
  // the Rimeblade: long blades of ice down each forearm
  if (form.blades) {
    const ice = new THREE.MeshStandardMaterial({ color: '#dff4ff', emissive: C.glow, emissiveIntensity: 0.5, roughness: 0.1, transparent: true, opacity: 0.85 });
    for (const arm of rig.arms || []) {
      const L = (arm.foreLen || 0.3) * 2.2;
      const b = new THREE.Mesh(hornGeo(L, L * 0.09, 0.25, { tip: 0.02 }), ice);
      b.position.set(arm.side * 0.02, 0, -0.02); b.rotation.set(Math.PI, 0, 0);
      (arm.elbow || arm.hand).add(b);
    }
  }
  // the Starborn Sovereign: a slow ring of little stars about him
  if (form.cosmic) {
    const stars = new THREE.Group(); stars.position.y = form.height * 0.55 / k;
    const m = new THREE.MeshBasicMaterial({ color: '#f0e0ff' }), g = new THREE.SphereGeometry(0.035 / k, 6, 4);
    for (let i = 0; i < 10; i++) { const s = new THREE.Mesh(g, m); const a = (i / 10) * Math.PI * 2; s.position.set(Math.cos(a) * 0.9 / k, Math.sin(i * 2.3) * 0.25 / k, Math.sin(a) * 0.9 / k); stars.add(s); }
    rig.root.add(stars);
    body.userData.spin = stars;
  }
  return body;
}

// A pillar of its element, rising round it while it changes (lasts `secs`); tick(k 0..1)
export function makePillar(color, height, radius) {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(radius, radius * 1.3, height, 24, 1, true); geo.translate(0, height / 2, 0);
  const mat = (op) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const outer = new THREE.Mesh(geo, mat(0.5)), inner = new THREE.Mesh(geo, mat(0.8));
  inner.scale.set(0.55, 1, 0.55);
  g.add(outer, inner);
  g.userData.tick = (k, t) => {
    const up = Math.min(1, k * 3), fade = 1 - Math.max(0, (k - 0.7) / 0.3);
    g.scale.set(0.6 + 0.4 * up + Math.sin(t * 30) * 0.03, up, 0.6 + 0.4 * up);
    outer.material.opacity = 0.5 * fade; inner.material.opacity = 0.8 * fade;
    inner.rotation.y = t * 6;
  };
  g.userData.dispose = () => { geo.dispose(); outer.material.dispose(); inner.material.dispose(); };
  return g;
}

// A ring on the ground: first a faint warning of where the blow will reach, then the blast going out.
// tick(warn 0..1, blast 0..1)
export function makeShockRing(color, radius) {
  const geo = new THREE.RingGeometry(0.82, 1, 48); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const ring = new THREE.Mesh(geo, mat);
  const g = new THREE.Group(); g.add(ring);
  g.userData.tick = (warn, blast) => {
    if (blast <= 0) { ring.scale.setScalar(radius * (0.3 + 0.7 * warn)); mat.opacity = 0.15 + 0.25 * warn; return; }
    ring.scale.setScalar(radius * (1 + blast * 0.15)); mat.opacity = 0.85 * (1 - blast);
  };
  g.userData.dispose = () => { geo.dispose(); mat.dispose(); };
  return g;
}
