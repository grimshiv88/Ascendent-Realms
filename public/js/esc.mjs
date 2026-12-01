// Text made safe to put inside HTML: & < > " ' become their entities, and null or undefined
// becomes nothing. Every window that builds HTML from names, chat or other words uses this one.
const ENTITY = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ENTITY[ch]);
