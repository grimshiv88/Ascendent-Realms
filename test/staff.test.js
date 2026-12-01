// Admin access: the Admin Board website is its own permission, only the owner gives it, and no
// other permission (Teleport, Move players, ...) opens the board without it.
const test = require('node:test');
const assert = require('node:assert');

test('the website permission alone opens the Admin Board', async () => {
  const ST = await import('../public/js/data/staff.mjs');
  const staff = require('../server/staff');
  const row = (perms) => ({ id: 2, email: 'helper@example.com', email_verified: true, admin_perms: JSON.stringify({ perms }) });
  // only teleport: a power in the game, never the board
  const tp = staff.access(row(['teleport']));
  assert.deepStrictEqual(staff.powersOf(row(['teleport'])), ['teleport']);
  assert.strictEqual(staff.canBoard(tp), false);
  // board powers without the website still don't open it
  assert.strictEqual(staff.canBoard(staff.access(row(['move', 'ban', 'world']))), false);
  // with the website, it opens
  assert.strictEqual(staff.canBoard(staff.access(row(['website', 'move']))), true);
  // the website permission is kept when the owner saves it, and is not a game power
  assert.deepStrictEqual(ST.cleanStaff({ perms: ['website', 'nonsense'] }).perms, ['website']);
  assert.ok(!ST.POWER_IDS.includes('website'));
  // the owner always may
  process.env.ADMIN_EMAILS = 'owner@example.com';
  assert.strictEqual(staff.canBoard(staff.access({ email: 'owner@example.com', email_verified: true })), true);
  // the game's own world boss button still works without the website, but only with Run the world
  assert.ok(ST.IN_GAME_ROUTES.includes('POST worldboss'));
  assert.ok(!ST.IN_GAME_ROUTES.includes('GET me') && !ST.IN_GAME_ROUTES.includes('POST move'));
  assert.strictEqual(ST.allowed(['teleport'], 'POST worldboss', {}), false);
  assert.strictEqual(ST.allowed(['world'], 'POST worldboss', {}), true);
});

test('an admin uses powers on their own character only with the self permission, never on other admins', async () => {
  const ST = await import('../public/js/data/staff.mjs');
  assert.deepStrictEqual(ST.cleanStaff({ perms: ['website', 'edit', 'self'] }).perms, ['website', 'edit', 'self']);
  assert.ok(!ST.POWER_IDS.includes(ST.SELF));
  // a player who is not an admin: always
  assert.strictEqual(ST.mayActOn(['edit'], false, false), true);
  // themselves (an admin): only with 'self'
  assert.strictEqual(ST.mayActOn(['edit'], true, true), false);
  assert.strictEqual(ST.mayActOn(['edit', 'self'], true, true), true);
  // another admin or the owner: never, even with 'self'
  assert.strictEqual(ST.mayActOn(['edit', 'self'], false, true), false);
});
