// Creatures you can ride (none of them a real animal: data/animals.mjs). Buy a Galemane, a Packling or a
// Dunestrider at any Farm Stand, or tame a Wild Galemane or a Dunestrider
// by feeding it three times (it has to trust you). The mount's item is kept with you (shown in the Pets, mounts & ships window, not the bag): while you
// have it the animal is yours. Press the Mount key (H at first) and the mount you chose in
// that window trots to you; the same key beside it gets you on, and again gets you off (F and E never do). It stays where you leave it.
// Speeds are in metres per second (you walk 3.4 and run 8 on foot: 12 and 29 km/h); players are
// always shown km/h (kmh() below). Raised 2026-12-01 so the huge land can be crossed: a horse gallops
// 79 km/h, a dragon flies over 400 km/h.
export const kmh = (ms) => Math.round(ms * 3.6);
// the fastest any mount may fly or run once its own speed and its skills are counted (the land
// has to load in time round you)
export const FLY_CAP = 190, RUN_CAP = 40;
export const MOUNTS = {
  horse: { name: 'Galemane', walk: 7, run: 22, jump: 5.2, about: 'walks 25 km/h, gallops 79 km/h' },
  wild_horse: { name: 'Wild Galemane', walk: 7.5, run: 25, jump: 5.6, about: 'walks 27 km/h, gallops 90 km/h' },
  camel: { name: 'Dunestrider', walk: 6, run: 17, jump: 3.6, sand: true, about: 'walks 22 km/h, runs 61 km/h, tireless on sand' },
  // dragons and wyverns: `fly` is their speed in the air (Space climbs, where you look steers, Shift dives, ` lands)
  peak_wyvern: { name: 'Peak Wyvern', walk: 6, run: 16, jump: 0, fly: 75, beast: true, about: 'flies 270 km/h, walks 22 km/h' },
  frost_wyvern: { name: 'Frost Wyvern', walk: 6, run: 16, jump: 0, fly: 70, beast: true, about: 'flies 252 km/h, walks 22 km/h' },
  fire_wyvern: { name: 'Fire Wyvern', walk: 6, run: 16, jump: 0, fly: 80, beast: true, about: 'flies 288 km/h, walks 22 km/h' },
  storm_dragon: { name: 'Storm Dragon', walk: 7, run: 18, jump: 0, fly: 120, beast: true, about: 'flies 432 km/h, walks 25 km/h' },
  frost_dragon: { name: 'Frost Dragon', walk: 7, run: 18, jump: 0, fly: 108, beast: true, about: 'flies 389 km/h, walks 25 km/h' },
  fire_dragon: { name: 'Fire Dragon', walk: 7, run: 18, jump: 0, fly: 112, beast: true, about: 'flies 403 km/h, walks 25 km/h' },
  donkey: { name: 'Packling', walk: 5, run: 14, jump: 3.6, about: 'walks 18 km/h, trots 50 km/h' },
};
// the item that makes each mount yours, best first (H calls the best one you have)
export const MOUNT_ITEMS = ['tamed_storm_dragon', 'tamed_fire_dragon', 'tamed_frost_dragon', 'tamed_fire_wyvern', 'tamed_frost_wyvern', 'tamed_peak_wyvern', 'tamed_horse', 'riding_horse', 'tamed_camel', 'riding_camel', 'riding_donkey'];
export const TAME_FEEDS = 3;     // cells it takes to tame a Wild Galemane or a Dunestrider
export const TAMEABLE = { wild_horse: 'tamed_horse', camel: 'tamed_camel' };
export const RIDE_FATIGUE = 0.35; // riding tires you this much as walking does
// Dragons and wyverns: beat one until it lands worn out (below 15% of its health), then use a
// Dragon Bridle on it (E beside it). You must be at least half its level. Kings can't be tamed.
export const BEAST_TAME = { peak_wyvern: 0.6, frost_wyvern: 0.55, fire_wyvern: 0.55, storm_dragon: 0.3, frost_dragon: 0.3, fire_dragon: 0.3 };
