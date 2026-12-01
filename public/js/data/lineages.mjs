// Lineages: the bloodlines within the horned folk (Beastkin) and the Giants. Shared by the browser
// and the server. Everyone is born to their race's base lineage; Commoners may take one of the
// lesser lineages, Nobles one of the noble lineages (see the Rulebook, "Lineages").
// No lineage has any animal part: horns, crests, stone and glowing Core lines only.
//
// Each lineage sets the look the body builder reads:
//   build  body plan changes (height in metres, bulk, muscle, shoulders)
//   horns  { count: 1 | 2, len, curve, sweep, spread, thick, from: 'brow' | 'temple', branch }
//   glow   colour of the Core lines and horn tips;  eyes  default eye colour;  iris  the glowing ring
//   hair   default hair colour;  horn  horn colour;  skin  default skin tone
export const LINEAGE_RANKS = ['base', 'common', 'noble'];

export const LINEAGES = {
  beastkin: {
    // everyone is born a Kin
    kin:       { rank: 'base', name: 'Kin', blurb: 'The common horned folk: two short horns and faint Core lines.',
                 build: { height: 1.85, bulk: 0.97, muscle: 0.55 },
                 horns: { count: 2, len: 0.55, curve: 0.35, sweep: 0.5, spread: 0.42, thick: 1, from: 'brow' },
                 glow: '#ff9a4a', eyes: '#e0a040', iris: '#ffd27a', hair: '#3a2a26', horn: '#2a2228', skin: '#e6c4a6' },
    // lesser lineages, open to Commoners
    swifthorn: { rank: 'common', name: 'Swifthorn', blurb: 'Lean and light, horns swept flat for speed.',
                 build: { height: 1.86, bulk: 0.92, muscle: 0.5 },
                 horns: { count: 2, len: 0.7, curve: 0.15, sweep: 0.95, spread: 0.4, thick: 0.8, from: 'temple' },
                 glow: '#7ad6ff', eyes: '#6ab8e0', iris: '#bfeaff', hair: '#2a2c36', horn: '#30343c', skin: '#ecd0b6' },
    ironhorn:  { rank: 'common', name: 'Ironhorn', blurb: 'Sturdy, with thick blunt horns like old iron.',
                 build: { height: 1.88, bulk: 1.06, muscle: 0.68, shoulders: 1.06 },
                 horns: { count: 2, len: 0.5, curve: 0.3, sweep: 0.35, spread: 0.5, thick: 1.35, from: 'brow' },
                 glow: '#d0a060', eyes: '#b08850', iris: '#e8c890', hair: '#4a3a30', horn: '#4a4648', skin: '#d8b090' },
    duskhorn:  { rank: 'common', name: 'Duskhorn', blurb: 'Quiet and watchful, one horn half hidden by the hair.',
                 build: { height: 1.83, bulk: 0.94, muscle: 0.5 },
                 horns: { count: 1, len: 0.65, curve: 0.1, sweep: 0.45, spread: 0, thick: 0.85, from: 'brow' },
                 glow: '#8a7ad0', eyes: '#8070b0', iris: '#c0b0ff', hair: '#1e1c26', horn: '#26222e', skin: '#e2c8b4' },
    // noble lineages
    hornblade: { rank: 'noble', name: 'Hornblade', blurb: 'Proud blade-masters with two long black horns sweeping back.',
                 build: { height: 1.9, bulk: 0.95, muscle: 0.6 },
                 horns: { count: 2, len: 1.15, curve: 0.55, sweep: 0.8, spread: 0.36, thick: 1, from: 'brow', branch: true },
                 glow: '#ff4a3a', eyes: '#e8302a', iris: '#ffb070', hair: '#b8322a', horn: '#141216', skin: '#eccaae' },
    ogre:      { rank: 'noble', name: 'Ogre', blurb: 'Broad, calm and immensely strong, with two short thick horns.',
                 build: { height: 2.05, bulk: 1.18, muscle: 0.9, shoulders: 1.14 },
                 horns: { count: 2, len: 0.6, curve: 0.25, sweep: 0.25, spread: 0.55, thick: 1.6, from: 'brow' },
                 glow: '#ff8a2a', eyes: '#e0902a', iris: '#ffd080', hair: '#5a2a7a', horn: '#e8dcc4', skin: '#d6a888', fangs: true },
    shade:     { rank: 'noble', name: 'Shade', blurb: 'Silent and cool, one thin straight horn; their Core lines fade in shadow.',
                 build: { height: 1.8, bulk: 0.9, muscle: 0.52 },
                 horns: { count: 1, len: 0.9, curve: 0.05, sweep: 0.3, spread: 0, thick: 0.7, from: 'brow' },
                 glow: '#4a6aff', eyes: '#a890e0', iris: '#e0d0ff', hair: '#16181e', horn: '#0e1016', skin: '#e8d4c4' },
    stormhorn: { rank: 'noble', name: 'Stormhorn', blurb: 'Restless and crackling, jagged horns tipped with sparking crystal.',
                 build: { height: 1.87, bulk: 0.94, muscle: 0.58 },
                 horns: { count: 2, len: 0.95, curve: 0.2, sweep: 0.6, spread: 0.46, thick: 0.95, from: 'temple', jagged: true, crystal: true, branch: true },
                 glow: '#4ad8ff', eyes: '#3ac0ff', iris: '#d0f6ff', hair: '#e8eef4', horn: '#262c3a', skin: '#e4ccb8' },
    emberhorn: { rank: 'noble', name: 'Emberhorn', blurb: 'Warm, steady guardians with crescent horns that glow from within.',
                 build: { height: 1.86, bulk: 1.0, muscle: 0.58 },
                 horns: { count: 2, len: 0.85, curve: 1.15, sweep: 0.2, spread: 0.5, thick: 1.1, from: 'temple' },
                 glow: '#ffb02a', eyes: '#f0b030', iris: '#fff0a0', hair: '#8a3a1a', horn: '#5a2a1a', skin: '#e8c0a0' },
  },
  giant: {
    stoneborn:   { rank: 'base', name: 'Stoneborn', blurb: 'The common stone titans: smooth plates and faint seams.', glow: '#e0a050' },
    fieldstone:  { rank: 'common', name: 'Fieldstone', blurb: 'Weathered brown stone, patient and plain.', glow: '#d8b070' },
    slatehide:   { rank: 'common', name: 'Slatehide', blurb: 'Thin layered slate plates, dark and sharp-edged.', glow: '#90a8c0' },
    ironvein:    { rank: 'common', name: 'Ironvein', blurb: 'Grey stone with veins of rust-red ore.', glow: '#d06a40' },
    graniteborn: { rank: 'noble', name: 'Graniteborn', blurb: 'The classic mountain titan, a crest of stone spines.', glow: '#ffb040' },
    rimeborn:    { rank: 'noble', name: 'Rimeborn', blurb: 'Cold and patient, pale plates edged with ice crystals.', glow: '#8ae0ff' },
    magmaborn:   { rank: 'noble', name: 'Magmaborn', blurb: 'Fierce, black basalt plates with glowing cracks between them.', glow: '#ff6a1a' },
    crystalborn: { rank: 'noble', name: 'Crystalborn', blurb: 'Wise and bright, plates of clear crystal over the shoulders.', glow: '#b080ff' },
    grovewarden: { rank: 'noble', name: 'Grovewarden', blurb: 'Gentle keepers of the land, mossy stone with small plants in the seams.', glow: '#7ad060' },
  },
};

export const BASE_LINEAGE = { beastkin: 'kin', giant: 'stoneborn' };

export const hasLineages = (raceId) => !!LINEAGES[raceId];

// The lineage a look asks for, or the race's base one
export function lineageOf(raceId, look = {}) {
  const set = LINEAGES[raceId];
  if (!set) return null;
  const id = set[look.lineage] ? look.lineage : BASE_LINEAGE[raceId];
  return { id, ...set[id] };
}

// Which lineages a character of this social standing may take (Noble > Commoner > Lowborn)
export function lineagesFor(raceId, standing = 'commoner') {
  const set = LINEAGES[raceId];
  if (!set) return [];
  const ranks = standing === 'noble' ? ['base', 'common', 'noble'] : standing === 'lowborn' ? ['base'] : ['base', 'common'];
  return Object.keys(set).filter((id) => ranks.includes(set[id].rank));
}
