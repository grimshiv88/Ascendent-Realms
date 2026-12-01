// The game's four policies (data/terms.mjs) in a reading window over the title screen. Each policy's
// name on the sign-up form (and on the screen that asks an older account to accept them) opens it;
// tabs along the top switch between them. Reading never ticks the box: accepting is the player's own tick.
import { DOCS, docOf, docHtml } from './data/terms.mjs';
import { closeKey } from './data/controls.mjs';

let box = null, opener = null;
function show(id) {
  const doc = docOf(id);
  for (const t of box.querySelectorAll('[role="tab"]')) {
    const on = t.dataset.doc === doc.id;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
  }
  const text = box.querySelector('.terms-text');
  text.innerHTML = docHtml(doc.id);
  text.setAttribute('aria-labelledby', `tab-${doc.id}`);
  text.scrollTop = 0;
}
function close() {
  box.hidden = true;
  opener?.focus?.(); // back to the policy name that opened it
}
export function openTerms(id = 'terms') {
  if (!box) {
    box = document.createElement('div');
    box.className = 'terms-view';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Game policies');
    box.innerHTML = `<div class="terms-box"><button type="button" class="terms-close" aria-label="Close">✕</button>
      <div class="terms-tabs" role="tablist" aria-label="Policies">${DOCS.map((d) => `<button type="button" role="tab" id="tab-${d.id}" data-doc="${d.id}" aria-controls="terms-text">${d.title}</button>`).join('')}</div>
      <div class="terms-text" id="terms-text" role="tabpanel" tabindex="0"></div>
      <button type="button" class="gold-button terms-done">Close</button></div>`;
    box.addEventListener('click', (e) => {
      const tab = e.target.closest('[role="tab"]');
      if (tab) { show(tab.dataset.doc); return; }
      if (e.target === box || e.target.closest('.terms-close, .terms-done')) close();
    });
    box.addEventListener('keydown', (e) => {
      if (closeKey(e)) { e.stopPropagation(); close(); return; }
      // arrows move between the tabs; Tab stays inside the window
      const tabs = [...box.querySelectorAll('[role="tab"]')];
      const at = tabs.indexOf(document.activeElement);
      if (at >= 0 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        const next = tabs[(at + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        show(next.dataset.doc); next.focus(); e.preventDefault();
      } else if (e.key === 'Tab') {
        const all = [...box.querySelectorAll('button:not([tabindex="-1"]), [tabindex="0"]')];
        const first = all[0], last = all[all.length - 1];
        if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
        else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
      }
    });
    document.body.appendChild(box);
  }
  opener = document.activeElement;
  box.hidden = false;
  show(id);
  box.querySelector('[role="tab"][aria-selected="true"]').focus();
}
