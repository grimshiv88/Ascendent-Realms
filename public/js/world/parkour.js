// Moving with weight: climbing cliffs, pulling up onto ledges, vaulting low fences and rocks,
// sliding, and the stamina they use. The movement itself lives in world.js's loop; this file finds
// what is in front of you (ledges, low things, cliffs) and poses the body for each move.
//
//   Climb:  a slope steeper than 45° (CLIFF) is a cliff. Walk into it and you climb, slowly, using
//           stamina. Run out and you slide back down. (City and castle walls can't be climbed.)
//           More Stamina, you hold on longer; more Agility and Strength, you climb faster.
//   Ledge:  Jump in front of a ledge your hands reach (a rock, a platform, the top of a bank), or
//           reach one while in the air, and you pull yourself up onto it.
//   Vault:  Jump while moving at a low thing (a fence, a low wall, a rock, up to about hip height)
//           and you vault over it, a hand on top, landing on the far side.
//   Over:   Jump at a wall too high to jump but with its top in your hands' reach (about 1.25x your
//           height: 2.25 m for most, more for the big races) and you haul yourself up onto it and
//           drop down the far side. Only a thin wall with level ground beyond it: never off a
//           rampart, a roof or a tower, never through a city's line, and not a wall someone built
//           on their own land (their fence keeps you out). Town, castle and city walls are higher.
//   Slide:  the Slide key while running drops you into a slide along the ground.
//   Sprint: tap Run twice and hold it: faster than running, using stamina.

export const CLIFF = 1.0; // rise per metre along the ground (1 = 45°) where walking turns into climbing
export const SPRINT = 1.3; // sprint speed, as a share of running
// stamina (the dodge roll's pool, combatfeel.js): per second while sprinting, per move for the others
// (climbing's cost and pace grow with your stats: climbCost/climbSpeed in data/game-data.mjs)
export const COST = { sprint: 9, mantle: 12, vault: 8, over: 14, slide: 10 };
export const MANTLE_S = 0.6; // seconds to pull up onto a ledge
export const VAULT_S = 0.5;
export const OVER_S = 1.2; // seconds to climb over a wall (up, over the top, and down)
export const OVER_REACH = 1.25; // the highest wall top you climb over, as a share of your height
export const SLIDE_S = 0.8;

// groundAt(x, z, fromY): the ground there (the highest surface you could step up to from fromY)
// blockedAt(x, z, r, y): the solid thing in the way of a body of radius r with its feet at y, or null
// roomAt(x, z, r, y): a body of radius r with its feet at y fits there (nothing solid, no stone)
export function createParkour({ groundAt, colliders, blockedAt, roomAt = () => true }) {
  // The top of a ledge in front of you that your hands reach, for feet at y facing heading: the
  // spot to stand on up there { x, y, z }, or null
  function ledgeAhead(x, y, z, heading, r, h) {
    const sx = Math.sin(heading), sz = Math.cos(heading), reach = h * 1.25;
    for (const d of [0.35, 0.7, 1.05]) {
      const px = x + sx * (r + d), pz = z + sz * (r + d);
      const top = groundAt(px, pz, y + reach - 0.8);
      const up = top - y;
      if (up > reach) return null; // a cliff face: too high to reach the top
      if (up < 0.75) continue; // (low enough to walk or jump up)
      if (blockedAt(px, pz, r * 0.7, top)) continue;
      return { x: px, y: top, z: pz };
    }
    return null;
  }

  // A low thing or a wall just in front of you to get over, and where you land beyond it:
  // { x, y, z, top, high } or null. Up to hip height you vault it (only `moving`); higher, up to
  // where your hands reach, you climb over it (`high`). Only where the ground beyond is about level
  // with yours and there is room to land.
  function vaultAhead(x, y, z, heading, r, h, moving = true) {
    const sx = Math.sin(heading), sz = Math.cos(heading), low = Math.min(1.5, h * 0.85), reach = h * OVER_REACH;
    let best = null;
    for (const e of colliders.near(x + sx * (r + 0.8), z + sz * (r + 0.8), 1.6)) {
      if (e.camOnly || !(e.r > 0) || e.r > 1.2 || e.kind === 'chest' || e.step) continue;
      const top = (e.y ?? groundAt(e.x, e.z, y)) + (e.height || 8);
      const up = top - y;
      if (up < 0.35 || up > reach) continue;
      if (up > low && e.piece) continue; // (a fence or wall someone built on their land: only what you can jump)
      if (up <= low && !moving) continue; // (standing at a low thing: a plain jump, as before)
      // in front of you, close, and not off to one side
      const ox = e.x - x, oz = e.z - z, along = ox * sx + oz * sz, side = Math.abs(ox * sz - oz * sx);
      if (along < 0 || along - e.r > r + (up > low ? 0.5 : 0.9) || side > e.r + r * 0.6) continue;
      if (!best || along < best.along) best = { e, along, top, high: up > low };
    }
    if (!best) return null;
    // a taller part of the same wall just beside the spot (a tower, a gate post) and it is no wall to climb
    if (best.high) for (const e of colliders.near(x + sx * best.along, z + sz * best.along, 2.4)) {
      if (e.camOnly || !(e.r > 0) || e.step) continue;
      const ox = e.x - x, oz = e.z - z, side = Math.abs(ox * sz - oz * sx);
      if (side < e.r + r && (e.y ?? groundAt(e.x, e.z, y)) + (e.height || 8) > best.top + 0.3) return null;
    }
    for (const extra of [0.35, 0.7, 1.05]) {
      const d = best.along + best.e.r + r + extra;
      const lx = x + sx * d, lz = z + sz * d, ly = groundAt(lx, lz, y + 0.5);
      if (Math.abs(ly - y) > 1.6 || blockedAt(lx, lz, r, ly) || !roomAt(lx, lz, r, ly)) continue;
      return { x: lx, y: ly, z: lz, top: best.top, high: best.high };
    }
    return null;
  }

  return { ledgeAhead, vaultAhead };
}

// ---------- poses (after animateCharacter; jointed bodies only) ----------
const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const L = (a, b, k) => a + (b - a) * k;
const jointed = (rig) => rig.arms && rig.legs && rig.legs[0]?.knee;

// Climbing a cliff: hands reach up in turn, knees come up under you. p = how far you have climbed.
export function poseClimb(rig, p) {
  if (!jointed(rig)) return;
  for (const arm of rig.arms) {
    const a = Math.sin(p + (arm.side > 0 ? 0 : Math.PI));
    arm.shoulder.rotation.x = -2.3 - 0.45 * a;
    arm.shoulder.rotation.z = arm.side * 0.3;
    if (arm.elbow) arm.elbow.rotation.x = -0.3 - 0.35 * (1 - a);
  }
  for (const leg of rig.legs) {
    const b = Math.sin(p + (leg.side > 0 ? Math.PI : 0));
    leg.hip.rotation.x = -0.75 - 0.45 * b;
    leg.knee.rotation.x = 0.95 + 0.5 * b;
  }
}

// Pulling up onto a ledge: hang from it, haul up to the chest, press down and step a knee up
export function poseMantle(rig, k) {
  if (!jointed(rig)) return;
  const pull = ease(k / 0.55), press = ease((k - 0.55) / 0.45);
  for (const arm of rig.arms) {
    arm.shoulder.rotation.x = L(L(-2.7, -0.9, pull), -0.25, press);
    arm.shoulder.rotation.z = arm.side * 0.25;
    if (arm.elbow) arm.elbow.rotation.x = L(L(-0.15, -1.7, pull), -0.2, press);
  }
  const knee = Math.sin(Math.PI * ease((k - 0.35) / 0.65));
  rig.legs.forEach((leg, i) => {
    const w = i === 0 ? knee : knee * 0.4; // one knee comes up onto the ledge first
    leg.hip.rotation.x = L(-0.1, -1.45, w);
    leg.knee.rotation.x = L(0.25, 1.7, w);
  });
}

// Vaulting: one hand on top, legs tucked and swung through to the side
export function poseVault(rig, k) {
  if (!jointed(rig)) return;
  const s = Math.sin(Math.PI * Math.max(0, Math.min(1, k)));
  for (const arm of rig.arms) {
    const plant = arm.side < 0; // the left hand goes down on the fence; the right is thrown out
    arm.shoulder.rotation.x = plant ? -0.95 * s : -0.6 * s;
    arm.shoulder.rotation.z = plant ? 0 : arm.side * 1.1 * s;
    if (arm.elbow) arm.elbow.rotation.x = plant ? -0.1 : -0.5 * s;
  }
  for (const leg of rig.legs) {
    leg.hip.rotation.x = -1.15 * s;
    leg.knee.rotation.x = 0.2 + 1.3 * s;
  }
}

// Sliding: the front leg out straight, the other folded under, hands back for balance.
// w = how far into the slide (0 -> 1 in, 1 -> 0 out), for easing in and out
export function poseSlide(rig, w) {
  if (!jointed(rig)) return;
  rig.legs.forEach((leg, i) => {
    leg.hip.rotation.x = L(leg.hip.rotation.x, i === 0 ? -1.25 : -0.25, w);
    leg.knee.rotation.x = L(leg.knee.rotation.x, i === 0 ? 0.15 : 1.75, w);
  });
  for (const arm of rig.arms) {
    arm.shoulder.rotation.x = L(arm.shoulder.rotation.x, 0.45, w);
    arm.shoulder.rotation.z = L(arm.shoulder.rotation.z, arm.side * 0.55, w);
    if (arm.elbow) arm.elbow.rotation.x = L(arm.elbow.rotation.x, -0.25, w);
  }
}
