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
  '/src/site/labels.ts',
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

function resolveManualChunk(id: string): string | undefined {
  const normalized = id.replace(/\\/g, '/');
  if (
    normalized.includes('/node_modules/react/') ||
    normalized.includes('/node_modules/react-dom/') ||
    normalized.includes('/node_modules/scheduler/')
  ) {
    return 'vendor-react';
  }
  const srcIndex = normalized.lastIndexOf('/src/');
  if (srcIndex === -1) return undefined;
  const rel = normalized.slice(srcIndex);
  if (SITE_CORE_MODULES.has(rel)) return 'site-core';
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
