// Voice chat's watch on bad words. While your mic is on in voice chat, the browser's own speech
// recognition writes down what you say, and each sentence goes to the server, which checks it like
// a chat message (server/moderation.js): a strong bad word bans you, the same as in the chat.
// Nothing is kept unless it was a bad word. Voice commands (voicecmd.js) already listen when they
// are on, so then what they hear is passed here instead of listening twice.
// Talking needs a browser that can do this (Chrome, Edge, Safari); in others you can only listen.
const Recognition = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition || null) : null;
export const speechWatchSupported = () => !!Recognition;

// the language you speak in voice chat (the speech recognition needs to know)
const LANG_KEY = 'ar.voice.lang';
export const WATCH_LANGS = [
  ['en-US', 'English'], ['ar-AE', 'العربية (الإمارات)'], ['ar-SA', 'العربية (السعودية)'], ['ar-EG', 'العربية (مصر)'],
  ['fr-FR', 'Français'], ['es-ES', 'Español'], ['pt-BR', 'Português'], ['de-DE', 'Deutsch'], ['it-IT', 'Italiano'],
  ['nl-NL', 'Nederlands'], ['tr-TR', 'Türkçe'], ['ru-RU', 'Русский'], ['pl-PL', 'Polski'], ['hi-IN', 'हिन्दी'], ['ur-PK', 'اردو'],
  ['fa-IR', 'فارسی'], ['id-ID', 'Bahasa Indonesia'], ['ms-MY', 'Bahasa Melayu'], ['fil-PH', 'Filipino'], ['zh-CN', '中文'],
  ['ja-JP', '日本語'], ['ko-KR', '한국어'],
];
export function watchLang() {
  let v = null;
  try { v = localStorage.getItem(LANG_KEY); } catch { /* blocked */ }
  if (WATCH_LANGS.some(([id]) => id === v)) return v;
  const nav = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
  return (WATCH_LANGS.find(([id]) => id === nav) || WATCH_LANGS.find(([id]) => id.split('-')[0] === nav.split('-')[0]) || WATCH_LANGS[0])[0];
}
export function setWatchLang(id) {
  try { localStorage.setItem(LANG_KEY, id); } catch { /* blocked */ }
}

// send(text): hands a sentence to the server; busy(): voice commands are listening already;
// onStop(why): the watch can't go on (the mic must go off)
export function createSpeechWatch({ send, busy, onStop }) {
  let want = false, rec = null, timer = null, failed = 0, sending = false;
  const queue = [];

  async function flush() {
    if (sending) return;
    sending = true;
    while (queue.length) {
      try { await send(queue.shift()); } catch { /* a ban reloads the page; anything else, go on */ }
    }
    sending = false;
  }
  function heard(text) {
    const t = String(text || '').trim();
    if (!want || !t) return;
    queue.push(t.slice(0, 500));
    flush();
  }
  function listen() {
    // voice commands just came on: they listen now, and pass on what they hear
    if (rec && busy()) { const r = rec; rec = null; try { r.abort(); } catch { /* already stopped */ } }
    if (!want || rec || busy()) return;
    const r = new Recognition();
    r.lang = watchLang();
    r.continuous = true;
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      failed = 0;
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) heard(e.results[i][0].transcript);
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { stop(); onStop('Talking in voice chat needs the browser to listen for bad words. Allow the microphone for this site, then turn your mic on again.'); }
      else if (e.error === 'network' || e.error === 'audio-capture') failed++;
    };
    // it stops after a while of quiet; the timer below starts it again
    r.onend = () => {
      if (rec === r) rec = null;
      if (want && failed > 5) { stop(); onStop('Your mic went off: the browser\'s speech service could not be reached, and voice chat needs it to check for bad words.'); }
    };
    try { r.start(); rec = r; } catch { rec = null; }
  }
  function start() {
    if (!Recognition) return false;
    want = true;
    failed = 0;
    listen();
    timer ||= setInterval(listen, 1500);
    return true;
  }
  function stop() {
    want = false;
    clearInterval(timer);
    timer = null;
    const r = rec;
    rec = null;
    try { r?.abort(); } catch { /* already stopped */ }
  }
  // a new language: listen again in it
  function relisten() {
    const r = rec;
    rec = null;
    try { r?.abort(); } catch { /* already stopped */ }
    listen();
  }
  return { start, stop, heard, relisten, get on() { return want; } };
}
