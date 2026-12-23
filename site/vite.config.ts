import { defineConfig } from 'vite';

// Where the site and the app answer: index.html writes both addresses into the page. An
// environment variable of the same name wins (VITE_APP_ORIGIN=http://localhost:5173 npm run dev
// leads to the local app). Every other place that names them: “The addresses” in deploy/README.md.
process.env.VITE_SITE_ORIGIN ??= 'https://www.sibylle.cc';
process.env.VITE_APP_ORIGIN ??= 'https://app.sibylle.cc';
// As the page says it: « app.sibylle.cc ».
process.env.VITE_APP_HOST = new URL(process.env.VITE_APP_ORIGIN).host;

export default defineConfig({
  server: {
    port: 5175,
    strictPort: true,
    // The app's colours are the site's too: src/main.js imports its tokens.css.
    fs: { allow: ['.', '../frontend/src/styles'] },
  },
  build: {
    // One script, loaded by the page itself: nothing to preload by hand.
    modulePreload: { polyfill: false },
  },
});
