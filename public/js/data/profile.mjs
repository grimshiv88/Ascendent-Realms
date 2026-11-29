// What a player says about themselves on the website's Profile page (server/profile.js keeps it).
// Shared by the website and the server.

export const BIO_MAX = 300;
// the picture is made square and small in the browser before it is sent (a JPEG, as base64)
export const PICTURE_SIDE = 256;
export const PICTURE_MAX = 60000;

// how they like to play: [id, name]
export const STYLES = [
  ['fighter', 'Fighter'], ['explorer', 'Explorer'], ['builder', 'Builder'], ['trader', 'Trader'],
  ['crafter', 'Crafter'], ['farmer', 'Farmer'], ['hunter', 'Hunter'], ['sailor', 'Sailor'], ['collector', 'Collector'],
];
const STYLE_NAMES = new Map(STYLES);
export const styleName = (id) => STYLE_NAMES.get(id) || null;
export const cleanStyle = (id) => (STYLE_NAMES.has(id) ? id : null);

// A bio is a few lines about the player in the game. The Terms forbid sharing real-life details,
// so links, email addresses and phone numbers are refused: what is wrong with it, or null.
export function bioTrouble(text) {
  if (text.length > BIO_MAX) return `Keep it to ${BIO_MAX} letters or fewer.`;
  if (/https?:|www\.|\.(com|net|org|gg|io|me|tv)\b|@\w/i.test(text)) return 'Links, emails and usernames from other sites can\'t go in your bio.';
  if (/(\d[\s().-]*){7,}/.test(text)) return 'Phone numbers can\'t go in your bio.';
  return null;
}
