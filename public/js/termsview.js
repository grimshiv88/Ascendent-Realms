// The game's Terms and Regulations and Privacy Policy (data/terms.mjs) in a window over the title
// screen: from the sign-up form's link, and from the screen that asks an older account to accept them.
import { termsHtml } from './data/terms.mjs';
import { closeKey } from './data/controls.mjs';

let box = null;
export function openTerms(at = 'terms') {
  if (!box) {
    box = document.createElement('div');
    box.className = 'terms-view';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Terms and Privacy Policy');
    box.innerHTML = `<div class="terms-box"><button type="button" class="terms-close" aria-label="Close">✕</button>
      <div class="terms-text">${termsHtml()}</div>
      <button type="button" class="gold-button terms-done">Close</button></div>`;
    const close = () => { box.hidden = true; };
    box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('.terms-close, .terms-done')) close(); });
    box.addEventListener('keydown', (e) => { if (closeKey(e)) { e.stopPropagation(); close(); } });
    document.body.appendChild(box);
  }
  box.hidden = false;
  box.querySelector(`#${at}`)?.scrollIntoView();
  box.querySelector('.terms-close').focus();
}
