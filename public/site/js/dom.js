// Small helpers for building the pages. Text always goes in as text (never as HTML), so nothing a
// player typed can run as code.

// h('a.card', { href: '#/' }, 'Home'): an element with classes, properties and children
export function h(spec, props, ...children) {
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'on') for (const [name, fn] of Object.entries(v)) el.addEventListener(name, fn);
    else if (k === 'style') for (const [name, value] of Object.entries(v)) el.style.setProperty(name, value);
    else if (k in el && k !== 'list' && k !== 'form') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}

// Put these children in place of whatever the element holds (empty ones are skipped)
export function fill(el, ...children) {
  el.replaceChildren(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}

export const number = (n) => Number(n || 0).toLocaleString('en');

// "3 minutes ago", "yesterday", or the date once it is more than a week old
export function ago(at, now = Date.now()) {
  const s = Math.max(0, (now - at) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 2 * 86400) return 'yesterday';
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} days ago`;
  return day(at);
}
export const day = (at) => new Date(at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
export const clock = (at) => new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
export const dayAndClock = (at) => new Date(at).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

// A form that can't be sent twice at once: the button waits, and what went wrong shows under it
export function form(className, fields, { label, send, done }) {
  const note = h('p.form-note', { role: 'status' });
  const button = h('button.button', { type: 'submit' }, label);
  const el = h(`form.${className}`, {
    novalidate: true,
    on: {
      async submit(e) {
        e.preventDefault();
        if (button.disabled) return;
        button.disabled = true;
        note.textContent = '';
        note.classList.remove('bad');
        try {
          const said = await send(Object.fromEntries(new FormData(el)), el);
          if (typeof said === 'string') note.textContent = said;
          done?.(el);
        } catch (err) {
          note.textContent = err.message;
          note.classList.add('bad');
        } finally { button.disabled = false; }
      },
    },
  }, fields, h('div.form-end', null, button, note));
  return el;
}

// A labelled box to type in (`rows` makes it a text area, `options` a list to pick from)
export function field(label, props) {
  const control = props.rows ? h('textarea', props) : props.options
    ? h('select', { ...props, options: undefined }, props.options.map(([value, text]) => h('option', { value }, text)))
    : h('input', props);
  return h('label.field', null, h('span.field-label', null, label), control);
}

// An action button that waits while its request runs and shows what went wrong beside it
export function act(label, run, className = 'button.small') {
  const bad = h('span.inline-bad', { role: 'alert' });
  const b = h(`button.${className}`, {
    type: 'button',
    on: {
      async click() {
        b.disabled = true;
        bad.remove();
        try { await run(); } catch (err) { bad.textContent = err.message; b.after(bad); } finally { b.disabled = false; }
      },
    },
  }, label);
  return b;
}
