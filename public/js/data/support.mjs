// Messages between a player and the Support Team (the game's owner, and any admin the owner lets
// answer them). A player opens a conversation on the website; the team reads and answers it there.
// Shared by the server (server/support.js) and the website's Support page.

export const TOPICS = {
  account: 'My account or sign-in',
  bug: 'Something is broken',
  player: 'Another player',
  ban: 'A ban or a mute',
  idea: 'An idea for the game',
  other: 'Something else',
};
export const MAX_SUBJECT = 80;
export const MAX_TEXT = 2000;
export const MAX_OPEN = 3;            // conversations one player can have open at once
export const MAX_NEW_PER_DAY = 5;     // new conversations one player can start in a day
export const MAX_MESSAGES = 200;      // messages in one conversation
export const REPLY_GAP_MS = 10000;    // the shortest time between two messages from the same side
export const OWNER_MAIL_GAP_MS = 10 * 60 * 1000; // the team gets at most one "new message" email this often

export const STATES = { open: 'Waiting for the team', answered: 'Answered', closed: 'Closed' };

// One line: no line breaks or control characters, single spaces, trimmed and cut to length
export const cleanLine = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// A message: line breaks are kept (never more than one empty line in a row), other control
// characters dropped, trimmed and cut to length
export const cleanBody = (v, max = MAX_TEXT) => String(v ?? '')
  .replace(/\r\n?|[\u2028\u2029]/g, '\n')
  .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
  .replace(/[ \t]+/g, ' ')
  .replace(/ ?\n ?/g, '\n')
  .replace(/\n{3,}/g, '\n\n')
  .trim()
  .slice(0, max)
  .trim();

// May someone with this admin access (see server/staff.js) read and answer Support messages?
export const canAnswer = (access) => !!access && (access.owner || access.perms.includes('support'));
