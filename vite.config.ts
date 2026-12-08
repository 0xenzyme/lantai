import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const SITE_CORE_MODULES = new Set([
  '/src/loader.ts',
  '/src/collection-timeline.ts',
  '/src/contract.ts',
  '/src/routing.ts',
  '/src/timeline-state.ts',
  '/src/app/skins.ts',
  '/src/app/util.ts',
  '/src/app/exporter.ts',
  '/src/app/svg-context.ts',
  '/src/react/location.ts',
  '/src/react/navigation-events.ts',
  '/src/site/escape.ts',
  '/src/site/format.ts',
  '/src/site/icons.ts',
  '/src/site/banner.ts',
  '/src/site/components.ts',
  '/src/site/data.ts',
  '/src/site/context.ts',
  '/src/site/discovery-state.ts',
  '/src/site/directory-cards.ts',
  '/src/site/portrait.ts',
  '/src/site/collection-views.ts',
  '/src/site/person-relation-graph.ts',
  '/src/site/study-store.ts',
  '/src/site/synchronicity.ts',
  '/src/site/share-cards.ts',
]);

const SITE_STUDY_MODULES = new Set([
  '/src/site/study.ts',
  '/src/site/study-controls.ts',
  '/src/site/compare.ts',
  '/src/site/year.ts',
  '/src/site/page-controls.ts',
]);

const SITE_PAGES_MODULES = new Set([
  '/src/site/collection.ts',
  '/src/site/concepts.ts',
  '/src/site/directories.ts',
  '/src/site/eras.ts',
  '/src/site/event.ts',
  '/src/site/home.ts',
  '/src/site/paths.ts',
  '/src/site/person.ts',
  '/src/site/places.ts',
  '/src/site/search.ts',
  '/src/site/page-loader.ts',
]);

function resolveManualChunk(id: string): string | undefined {
  const normalized = id.replace(/\\/g, '/');
  if (
    normalized.includes('/node_modules/react/') ||
    normalized.includes('/node_modules/react-dom/') ||
    normalized.includes('/node_modules/scheduler/')
  ) {
    return 'vendor-react';
  }
  if (
    normalized.includes('/node_modules/d3-scale/') ||
    normalized.includes('/node_modules/d3-selection/') ||
    normalized.includes('/node_modules/d3-zoom/') ||
    normalized.includes('/node_modules/d3-')
  ) {
    return 'vendor-d3';
  }
  const srcIndex = normalized.lastIndexOf('/src/');
  if (srcIndex === -1) return undefined;
  const rel = normalized.slice(srcIndex);
  if (SITE_CORE_MODULES.has(rel)) return 'site-core';
  if (SITE_STUDY_MODULES.has(rel)) return 'site-study';
  if (SITE_PAGES_MODULES.has(rel)) return 'site-pages';
  return undefined;
}

export default defineConfig({
  plugins: [react()],
  base: '/',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: resolveManualChunk,
      },
    },
  },
  server: {
    port: 5180,
    open: false,
    watch: {
      ignored: ['**/.playwright-cli/**'],
    },
  },
});
