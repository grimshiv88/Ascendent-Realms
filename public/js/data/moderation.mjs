// Automatic bans for bad words. Shared by the game, the server and the Admin Board.
// A strong bad word (see data/badwords.mjs) in the chat, or said in voice chat, is a strike. Each
// strike bans the player straight away, for longer each time, and the owner is told (the Admin
// Board's Monitor tab, and an email). A strike is forgotten after a year; the owner can pardon one,
// which also lifts the ban it gave. Mild words are only hidden.

export const BAN_LADDER = [1, 3, 7, 30, -1]; // days for the 1st, 2nd, 3rd, 4th strike; -1 = for good
export const STRIKE_DAYS = 365;              // a strike counts for this long
export const AUTO = 'Automatic:';            // how an automatic ban's reason begins

// days banned for this strike (1 = the first): -1 is for good
export const banDaysFor = (strike) => BAN_LADDER[Math.min(Math.max(1, strike), BAN_LADDER.length) - 1];

export const SOURCES = { chat: 'chat', voice: 'voice chat', profile: 'your profile' };

// the reason the player is shown
export function banReason(strike, source) {
  const days = banDaysFor(strike);
  const next = strike < BAN_LADDER.length ? banDaysFor(strike + 1) : null;
  return `${AUTO} a bad word in ${SOURCES[source] || 'the chat'} (strike ${strike} of ${BAN_LADDER.length}; ${
    days === -1 ? 'the last one' : `next time ${next === -1 ? 'banned for good' : `${next} days`}`})`;
}

// "1 day", "3 days", "for good"
export const banWords = (days) => (days === -1 ? 'for good' : `${days} day${days === 1 ? '' : 's'}`);
