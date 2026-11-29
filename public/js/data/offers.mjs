// Trade offers sent from the website (server/offers.js): you offer a friend things from your bag
// and coins, and may ask a price in coins. Nothing moves until they accept; then it all moves at once.
export const MAX_OUT = 5;                    // offers you can have waiting at one time
export const OFFER_MS = 3 * 86400 * 1000;    // an unanswered offer lapses after three days
export const KEEP_MS = 7 * 86400 * 1000;     // answered offers stay on the page this long
export const BAG_SLOTS = 30;
