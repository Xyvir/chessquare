import { defineConfig } from 'vite';

// The demo is served from a sub-path on GitHub Pages, so assets use relative
// paths. That also works when the folder is opened any other way.
export default defineConfig({
  base: './',
});
