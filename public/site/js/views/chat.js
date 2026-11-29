// Chat, outside the game: the general chat, your private chats with friends, and the chats of the
// rooms, party and guild you are in. The same messages as in the game, cleaned by the same filter.
import { h, fill, clock, day, form } from '../dom.js';
import { api } from '../api.js';
import { accountPage } from './gate.js';
import { MAX_MESSAGE } from '../../../js/data/social.mjs';

const EVERY_MS = 4000;  // how often new messages are asked for while the page is in view
const KEEP = 300;       // messages kept on the page

export default function chat() {
  return accountPage('Chat', 'Sign in with your game account to chat with your friends and the realm.', () => {
    let after = 0, timer = null, gone = false, heard = false, channel = 'general';
    const messages = [];          // every message heard, oldest first
    const unread = new Map();     // channel -> messages not yet looked at
    let friends = [], rooms = [];
    const channels = h('ul.channels');
    const log = h('ol.chat-log', { 'aria-live': 'polite' });
    const status = h('p.quiet', { role: 'status' }, 'Listening for messages…');
    const text = h('input', { name: 'text', maxLength: MAX_MESSAGE, autocomplete: 'off', placeholder: 'Write a message', 'aria-label': 'Message' });

    const line = (m) => h(`li.chat-line${m.mine ? '.mine' : ''}`, null,
      h('span.chat-who', null, m.from), h('span.chat-text', null, m.text), h('time.chat-when', { title: day(m.at) }, clock(m.at)));
    function drawLog() {
      const mine = messages.filter((m) => m.channel === channel);
      const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
      fill(log, ...(mine.length ? mine.map(line) : [h('li.quiet', null, channel === 'general' ? 'Nobody has spoken yet.' : 'No messages here yet. Say hello.')]));
      if (atEnd) log.scrollTop = log.scrollHeight;
    }
    function drawChannels() {
      const item = (id, name, note) => h('li', null, h('button.channel', { type: 'button', 'aria-pressed': String(id === channel), on: { click() { channel = id; unread.delete(id); drawChannels(); drawLog(); log.scrollTop = log.scrollHeight; text.focus(); } } },
        h('span', null, name), note && h('span.channel-note', null, note), unread.get(id) ? h('span.count', null, String(unread.get(id))) : null));
      fill(channels, 
        item('general', 'General', 'Everyone'),
        ...rooms.map((r) => item(r, r)),
        ...friends.map((f) => item(f.name, f.name, f.online ? 'In the realm' : 'Away')),
        friends.length ? null : h('li.quiet', null, 'Private chats are with friends. Add friends in the game to chat with them here.'));
    }
    function hear(r) {
      for (const m of r.messages || []) {
        if (m.id <= after) continue;
        after = m.id;
        messages.push(m);
        if (heard && m.channel !== channel && !m.mine) unread.set(m.channel, (unread.get(m.channel) || 0) + 1);
      }
      heard = true; // what was already there on opening the page isn't counted as new
      if (messages.length > KEEP) messages.splice(0, messages.length - KEEP);
      friends = r.friends || [];
      rooms = r.rooms || [];
      // a chat you were in is gone (unfriended, left the party): back to General
      if (channel !== 'general' && !rooms.includes(channel) && !friends.some((f) => f.name === channel)) channel = 'general';
      status.textContent = r.announcement ? `Announcement: ${r.announcement.text}` : '';
      drawChannels();
      drawLog();
    }
    async function listen() {
      if (gone) return;
      if (!document.hidden) {
        try { hear(await api(`social?after=${after}`)); } catch (e) { status.textContent = e.message; if (e.status === 401 || e.status === 403) return; }
      }
      if (!gone) timer = setTimeout(listen, EVERY_MS);
    }
    listen();

    return {
      el: h('div.chat', null,
        h('nav.chat-side', { 'aria-label': 'Chats' }, channels),
        h('div.chat-main', null, log,
          form('chat-send', [text], {
            label: 'Send',
            async send(v, f) {
              if (!v.text.trim()) return;
              hear(await api('chat', { text: v.text, to: channel === 'general' ? undefined : channel, after }));
              f.reset();
              log.scrollTop = log.scrollHeight;
            },
          }),
          status)),
      leave() { gone = true; clearTimeout(timer); },
    };
  });
}
