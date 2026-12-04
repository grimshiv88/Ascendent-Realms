// Admin access for other accounts. The game's owner (the accounts in ADMIN_EMAILS) can do everything
// and is the only one who can give or take away admin access. Each admin the owner makes gets only
// the permissions the owner ticks for them: some are powers on the Admin Board, some are powers in
// the game itself (flying, not dying, ...).

// Opening the Admin Board website is its own permission, which only the owner gives. Without it an
// admin can't open the board at all, whatever else is ticked: someone given only Teleport (or any
// other power) just has that power in the game.
export const WEBSITE = 'website';
// Using their board powers on their own character is its own permission too (only the owner gives it)
export const SELF = 'self';
// Powers on the Admin Board (each needs the website permission too)
export const BOARD_PERMS = [
  [WEBSITE, 'Open the Admin Board website', 'Sign in to this board. Without this, nothing else here works for them and they never see the board: their game powers still work in the game.'],
  ['mute', 'Mute players', 'Stop a player chatting for a while.'],
  ['ban', 'Ban players', 'Ban a player for some days (up to the most days you allow). Only you can ban forever.'],
  ['kick', 'Sign players out', 'Sign a player out on every device.'],
  ['chat', 'Read and clean the chat', 'See the general chat and remove messages.'],
  ['reports', 'Handle reports', 'See players\' reports and close them.'],
  ['support', 'Answer Support messages', 'Read and answer what players write to the Support Team on the website.'],
  ['announce', 'Announcements', 'Show a message across the top of everyone\'s screen.'],
  ['move', 'Move players', 'Carry a player to a place, to coordinates or to another player (and yourself to a player).'],
  ['heal', 'Heal players', 'Heal a player fully and mend their bones.'],
  ['edit', 'Change characters', 'Levels, coins, stats, items, skills, race and class, childhood, gifts and pets.'],
  [SELF, 'Use these on their own character', 'Let them use the powers ticked here on their own character too (change it, heal it, move it, ...). Without this they can use them only on players who are not admins.'],
  ['world', 'Run the world', 'City bridges, monster attacks, bringing back dragons, thrones, land, caves and houses, health numbers, faction leaders.'],
];
// Powers in the game (the owner always has all of them)
export const GAME_POWERS = [
  ['fly', 'Fly', 'Fly over the land. Fly up (Space) goes up, and the Fly down key the player picks in Settings → Controls goes down (Shift until one is picked).'],
  ['nodeath', 'Can\'t die', 'Nothing can kill them: they stay on at least 1 HP and never die.'],
  ['speed', 'Run fast', 'Walk and run faster: pick how fast on the slider (1.5× to 10×).'],
  ['teleport', 'Teleport', 'Tap any place on the world map to go there at once.'],
  ['weather', 'Call the weather', 'Call rain, a thunderstorm, snow, a blizzard, a sandstorm, ashfall, fog, heat or a tornado where they stand, for everyone there, for 5 minutes; or clear the sky.'],
  ['reveal', 'See hidden places', 'Every hidden place shows on their map and minimap: the uncharted islands and lands, dens and monster villages where they truly are, caves, Dungeons, Monster Towers and Camps, the Tidekin\'s cities, and every town\'s name.'],
  ['land', 'Shape the land', 'Clear and flatten any plot, their own or anyone\'s, for nothing, from the Land window (L).'],
  ['radar', 'Dragon radar', 'A radar of every dragon and wyvern: where each one is, how far, and whether it is alive or slain.'],
];
export const ALL_PERMS = [...BOARD_PERMS, ...GAME_POWERS].map(([id]) => id);
export const POWER_IDS = GAME_POWERS.map(([id]) => id);
export const BAN_DAYS_DEFAULT = 3; // the longest ban a new admin may give, unless the owner says more
export const BAN_DAYS_MAX = 365;

// What the owner sends when making an admin, made safe: { perms: [...], banDays }
export function cleanStaff(v) {
  const perms = [...new Set((Array.isArray(v?.perms) ? v.perms : []).filter((p) => ALL_PERMS.includes(p)))];
  const n = Math.round(Number(v?.banDays));
  const banDays = Number.isFinite(n) ? Math.min(BAN_DAYS_MAX, Math.max(1, n)) : BAN_DAYS_DEFAULT;
  return { perms, banDays };
}

// May this admin open the Admin Board website? (the owner always may)
export const canOpenBoard = (perms) => Array.isArray(perms) && perms.includes(WEBSITE);
// Requests the game itself makes (not the board), allowed without the website permission but still
// needing their own permission: breaking a sleeping world boss's seal from the button by its seal.
export const IN_GAME_ROUTES = ['POST worldboss'];

// Which permission each Admin Board request needs. A request not listed here is for the owner alone
// (passwords, birth dates, deleting accounts, past lives, the log, and giving admin access).
export const ROUTE_PERMS = {
  // looking
  'GET stats': 'any', 'GET accounts': 'any', 'GET online': 'any', 'GET player': 'any', 'GET catalogue': 'any', 'GET me': 'any',
  'GET chat': 'chat', 'GET reports': 'reports', 'GET monitor': 'reports', 'POST monitor/seen': 'reports', 'POST monitor/pardon': 'ban', 'GET world': ['world', 'announce'], 'GET tuning': 'world', 'GET deathwait': 'world', 'GET sects': 'world', 'GET skills': 'edit',
  // doing
  'POST mute': 'mute', 'POST ban': 'ban', 'POST signout': 'kick', 'POST chat/delete': 'chat', 'POST reports/close': 'reports',
  // "pretending to be the other gender": proven moves the account (a second time bans: the owner alone)
  'POST reports/gender': 'ban',
  'POST announce': 'announce', 'POST move': 'move', 'POST edit': 'edit', 'POST skip/childhood': 'edit',
  'POST gates': 'world', 'POST take': 'world', 'POST artifact': 'world', 'POST kings/reset': 'world', 'POST tuning': 'world', 'POST deathwait': 'world', 'POST sects': 'world',
  // gifts and pets (Change characters), monster attacks and bringing back the great beasts (Run the world)
  'GET gifts': 'edit', 'POST gift': 'edit', 'POST gift/unsend': 'edit', 'POST pet': 'edit',
  // one player's land: see it on the Land card, take it back or give more (server/adminland.js)
  'GET land': 'world', 'POST land': 'world',
  'GET raids': 'world', 'POST raid': 'world', 'POST raid/end': 'world', 'POST revive': 'world', 'GET worldbosses': 'world', 'POST worldboss': 'world',
  // the Kings & dragons tab: crowns and great beasts (Run the world), a player's own dragon (Change characters)
  'GET kingsdragons': 'world', 'POST beast': 'world', 'POST court': 'world', 'POST dragon': 'edit',
};
// Board requests that act on one player (by id): an admin the owner made can't use them on the owner
// or on another admin
export const ON_A_PLAYER = ['POST mute', 'POST ban', 'POST reports/gender', 'POST signout', 'POST move', 'POST edit', 'POST skip/childhood', 'POST sects', 'POST pet', 'POST gift', 'POST land', 'POST dragon'];

// May an admin the owner made use a power on this player? Never on the owner or another admin; on
// themselves only with the 'self' permission. (`self`: the player is the admin; `guarded`: the player
// is the owner or an admin.)
export const mayActOn = (perms, self, guarded) => !guarded || (self && Array.isArray(perms) && perms.includes(SELF));

// May someone with these permissions make this request? (`body` for Heal, which goes through edit)
export function allowed(perms, key, body) {
  const need = ROUTE_PERMS[key];
  if (!need) return false;
  if (need === 'any') return true;
  if (key === 'POST edit' && !perms.includes('edit')) {
    // healing alone is its own permission
    return perms.includes('heal') && body && Object.keys(body).every((k) => k === 'id' || k === 'heal');
  }
  return (Array.isArray(need) ? need : [need]).some((p) => perms.includes(p));
}
