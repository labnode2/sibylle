// « Télécharger »: installs the app, which lives at an address of its own. Chrome and Edge on a
// computer can do it from here, with their own dialog (Web Install API, since version 158). Every
// other browser, and any phone, only installs the page it is on: a card then says how, starting with
// the app's address.
import { scrollBehavior } from './motion.js';

const APP = import.meta.env.VITE_APP_ORIGIN;

// The app's manifest names no id: its id is then its start_url, the app's front page.
const SIBYLLE = { manifest: `${APP}/manifest.webmanifest`, manifestId: `${APP}/` };

export function startInstall(zone) {
  const button = zone.querySelector('[data-install-button]');
  const guide = zone.querySelector('[data-install-guide]');

  function open() {
    guide.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    guide.focus({ preventScroll: true });
    // Whatever is below the screen comes into view, without losing the card's top.
    const { top, bottom } = guide.getBoundingClientRect();
    const hidden = Math.min(bottom + 16 - innerHeight, top - 16);
    if (hidden > 0) scrollBy({ top: hidden, behavior: scrollBehavior() });
  }

  function close({ focus = false } = {}) {
    guide.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (focus) button.focus();
  }

  let asked = 0; // when the browser was asked to install, until it answers

  async function install() {
    asked = performance.now();
    try {
      await navigator.install(SIBYLLE);
      close();
    } catch (error) {
      // Cancelled in the browser's dialog: that is the visitor's answer. Nobody answers within half
      // a second, though: the browser refused by itself (a private window, a company's rule).
      const cancelled = error.name === 'AbortError' && performance.now() - asked > 500;
      if (!cancelled) open();
    }
    asked = 0;
  }

  button.addEventListener('click', () => {
    if (!guide.hidden) close();
    else if (!('install' in navigator)) open();
    else if (!asked) void install();
    // Clicked again, and later than a double click: the browser has shown nothing.
    else if (performance.now() - asked > 1000) open();
  });
  guide
    .querySelector('[data-install-close]')
    .addEventListener('click', () => close({ focus: true }));
  zone.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !guide.hidden) close({ focus: true });
  });
  // A click elsewhere, or the keyboard gone on to another part of the page.
  document.addEventListener('pointerdown', (event) => {
    if (!guide.hidden && !zone.contains(event.target)) close();
  });
  zone.addEventListener('focusout', ({ relatedTarget: next }) => {
    if (!guide.hidden && next && next !== button && !guide.contains(next)) close();
  });
}
