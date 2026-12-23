// The page itself is in index.html, texts included. Here: its fonts and styles, tomorrow's date, the
// « Télécharger » button and the carousel.
import '@fontsource/jacquard-12/latin.css';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource/geist-mono/latin-500.css';
import '@fontsource/geist-mono/latin-600.css';
import '@fontsource/geist-mono/latin-700.css';
import '../../frontend/src/styles/tokens.css';
import './styles/base.css';
import './styles/sections.css';

import { startCarousel } from './carousel.js';
import { startInstall } from './install.js';

// « Édition de demain, jeudi 24 décembre 2026 », and « Demain, jeudi 24 décembre » on a phone. The
// first of a month is « 1er » in French, which the browsers leave as « 1 ».
const tomorrow = new Date();
tomorrow.setDate(tomorrow.getDate() + 1);
const day = tomorrow
  .toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  .replace(' 1 ', ' 1er ');
document.querySelector('[data-edition="long"]').textContent =
  `Édition de demain, ${day} ${tomorrow.getFullYear()}`;
document.querySelector('[data-edition="short"]').textContent = `Demain, ${day}`;

startInstall(document.querySelector('[data-install]'));
startCarousel(document.querySelector('[data-carousel]'));
