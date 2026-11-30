// The game's Terms and Regulations, and its Privacy Policy. Every player reads and accepts them
// before playing: at sign-up, and again on their next visit whenever TERMS_VERSION goes up (raise
// it whenever a rule here changes in a way players must agree to). Shown in the game
// (accountsteps.js) and on their own page (terms.html). Shared by the game and the server.

export const TERMS_VERSION = 1;
export const TERMS_DATE = '29 November 2026';

// [heading, [paragraph, ...]]; a paragraph starting with "• " is a point in a list
export const TERMS = [
  ['1. These terms', [
    'Ascendant Realms ("the game") is an online adventure game run by its owner ("we", "us"). By making an account or playing, you agree to these Terms and Regulations and to the Privacy Policy below. If you do not agree, please do not play.',
    'If you are under 18, read these terms with a parent or guardian. They must agree to them for you, and they are responsible for how you use the game.',
    'Questions, appeals and requests go to the Support Team: for now through the Report button in the game; a Support page is coming on the game\'s website.',
  ]],
  ['2. Age rules', [
    '• You must be 12 or older to play. Accounts of players under 12 are blocked.',
    '• Every being in the game is a Construct (a machine with skin, run by a Core Crystal), not a living creature. Players under 14 see no torn skin, spilt oil or cut-off limbs. Fallen creatures simply fall.',
    '• Voice chat is for players 16 and over.',
    '• Your birth date must be your real one. It cannot be changed by you later. An account made with a false birth date may be closed.',
  ]],
  ['3. Your account', [
    '• Keep your password to yourself. You are responsible for everything done on your account. We recommend turning on 2-step sign-in.',
    '• Do not share, sell, buy or lend accounts, characters, items or coins for real money or anything outside the game.',
    '• Your username must not contain bad words, hate, or the name of a real person you are pretending to be.',
    '• You need a working email. It confirms the account is yours and lets you get it back.',
  ]],
  ['4. How to behave', [
    'The realm is shared by players of many ages, countries and faiths. Treat everyone with respect.',
    '• No bad words, swearing or insults, in any language, in the chat or in voice chat.',
    '• No bullying, harassment, threats, hate speech, or mocking anyone\'s religion, race, country or family.',
    '• No sexual talk or content of any kind, and never ask anyone for photos, meetings or personal details.',
    '• Never share your own or anyone else\'s real name, address, phone number, school or passwords.',
    '• No pretending to be the game\'s owner, an admin or the Support Team.',
    '• No spam, advertising, links to other sites, or scams (including fake trades).',
  ]],
  ['5. Automatic bans for bad words', [
    'Every chat message, and while your mic is on, everything you say in voice chat, is checked for bad words in many languages. Mild words are only hidden with ####. A strong bad word (swearing, insults, slurs, sexual words or threats) is a strike, and you are banned straight away:',
    '• 1st strike: banned 1 day. 2nd strike: 3 days. 3rd strike: 7 days. 4th strike: 30 days. 5th strike: banned for good.',
    '• A strike stops counting one year after it was given.',
    '• The game\'s owner is told about every strike and can read what was said. If a strike was a mistake, the owner can pardon it, which lifts the ban.',
  ]],
  ['6. Fair play', [
    '• No cheating: no hacks, bots, scripts, macros that play for you, modified game files, or tools that read or change the game\'s data.',
    '• No using bugs or glitches to gain coins, items, levels or an advantage. If you find one, report it, do not use it.',
    '• No attacking, overloading or trying to break into the game\'s servers, or other players\' accounts.',
    'Breaking these rules can lead to a ban of any length, removal of what was gained, or closing the account, decided by the game\'s owner.',
  ]],
  ['7. Bans, mutes and appeals', [
    'The game\'s owner and the admins the owner appoints may warn, mute, ban or close accounts that break these rules. A banned player is shown the reason and how long the ban lasts. If you think a ban was a mistake, tell the Support Team; the owner will look at it.',
  ]],
  ['8. The game world and its items', [
    '• Coins, items, land, houses, pets and everything else in the game are part of the game. They have no real-money value and are not your property: you may use them in the game while your account is in good standing.',
    '• To keep the game fair and working, we may change, balance, move or reset things in the game, including characters, items and prices.',
    '• The game has no music, no alcohol or other haram goods, and no gambling with real money.',
    '• If the game ever sells anything for real money, the shop will show its own terms first.',
  ]],
  ['9. What you write', [
    'You are responsible for what you write and say in the game (chat, names, signs, notes). By posting it you allow the game to show it to other players. We may hide or remove anything that breaks these rules.',
  ]],
  ['10. The game as it is', [
    'The game is still being built. It may change, stop for updates, lose progress through a fault, or be down at times, and updates may be required to keep playing. We work to keep it safe and running, but we provide it as it is, without promises, and are not responsible for losses caused by downtime, bugs or other players, as far as the law allows.',
  ]],
  ['11. Ending your account', [
    'You may stop playing at any time and ask the Support Team to delete your account. We may close an account that seriously or repeatedly breaks these terms.',
  ]],
  ['12. Changes to these terms', [
    'When these terms change, you will be asked to read and accept them again before you play. The date at the top shows the latest version.',
  ]],
  ['13. Law', [
    'These terms follow the laws of the United Arab Emirates. Nothing here takes away rights that the law of your own country gives you.',
  ]],
];

export const PRIVACY = [
  ['1. What the game keeps about you', [
    '• Your account: username, email, password (only in a scrambled form that nobody can read back, not even us), birth date, and the country you chose.',
    '• Your character and progress: level, items, coins, land, friends, settings, keys, and where you are in the world.',
    '• What you write: chat messages (the general chat keeps only the newest 300; private chats are kept for the two players in them), player reports, map notes.',
    '• Strikes: when a bad word is found, what was said and the ban it gave, for the owner to check.',
    '• Signing in: a sign-in token in your browser, and the codes we email you (each runs out within minutes).',
  ]],
  ['2. Voice', [
    '• Voice chat goes through LiveKit, a voice service. We do not record it.',
    '• While your mic is on in voice chat, your browser\'s own speech recognition (made by your browser\'s maker, such as Google for Chrome or Apple for Safari) turns what you say into text. Only that text comes to the game\'s server, which checks it for bad words and keeps nothing, unless it found a strong bad word (then it is kept as a strike).',
    '• Voice commands use the same speech recognition. What you say for a command is never shown to other players.',
  ]],
  ['3. Why we keep it', [
    'To run the game and save your progress, keep accounts safe (email codes, 2-step sign-in), apply the age rules, keep the chat clean and enforce these terms, send the emails you need (confirming your email, password resets, Colosseum notices you can turn off), and fix problems.',
  ]],
  ['4. Who else handles it', [
    'Only services that run the game for us: Vercel (the game\'s server), Supabase (the database), Resend (emails), LiveKit (voice chat) and your browser\'s speech recognition. We never sell your data, show no adverts and use no tracking cookies. Your browser keeps some settings for the game (like your keys) on your own device.',
  ]],
  ['5. Who can see what', [
    '• Other players see your username, character and what you write in the chat. Your Status, location on the map and party invites follow the privacy choices in your Status window.',
    '• Nobody else sees your email, birth date or password.',
    '• The game\'s owner and the admins the owner appoints can see accounts and chat to keep the game safe.',
  ]],
  ['6. How long it is kept', [
    'Your account and character are kept while your account exists. When an account is deleted, its data is removed (copies in backups disappear within a few weeks). Strike records are kept for up to two years.',
  ]],
  ['7. Children', [
    'Nobody under 12 can play. We ask only for what the game needs. A parent or guardian can ask the Support Team to see or delete their child\'s account.',
  ]],
  ['8. Your rights', [
    'You can ask the Support Team to show you what is kept about you, to correct it (your birth date can only be corrected by the game\'s owner), or to delete your account.',
  ]],
  ['9. Keeping it safe', [
    'Passwords are scrambled with a strong one-way method, 2-step sign-in is available, and the database cannot be read from outside the game\'s own server.',
  ]],
];

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// both documents as HTML (for the game's accept screen and terms.html)
export function termsHtml() {
  const part = (list) => list.map(([h, paras]) => {
    let html = `<h4>${esc(h)}</h4>`, open = false;
    for (const p of paras) {
      const point = p.startsWith('• ');
      if (point && !open) { html += '<ul>'; open = true; }
      if (!point && open) { html += '</ul>'; open = false; }
      html += point ? `<li>${esc(p.slice(2))}</li>` : `<p>${esc(p)}</p>`;
    }
    return html + (open ? '</ul>' : '');
  }).join('');
  return `<h3 id="terms">Terms and Regulations</h3><p class="terms-date">Version ${TERMS_VERSION}, ${esc(TERMS_DATE)}</p>${part(TERMS)}
    <h3 id="privacy">Privacy Policy</h3>${part(PRIVACY)}`;
}
