/// <reference types="vitest/config" />
import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

function pagesSpaFallback() {
  return {
    name: 'pages-spa-fallback',
    closeBundle() {
      const index = resolve(import.meta.dirname, 'dist/index.html');
      if (existsSync(index)) {
        copyFileSync(index, resolve(import.meta.dirname, 'dist/404.html'));
      }
    },
  };
}

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? listFiles(join(dir, e.name)) : [join(dir, e.name)],
  );
}

/** Fill in the service worker's build id and the app shell to precache (not the address packs). */
function offlineServiceWorker() {
  return {
    name: 'offline-service-worker',
    closeBundle() {
      const dist = resolve(import.meta.dirname, 'dist');
      const sw = join(dist, 'sw.js');
      if (!existsSync(sw)) return;
      const shell = listFiles(dist)
        .map((f) => relative(dist, f).split('\\').join('/'))
        .filter((f) => !f.startsWith('addresses/') && !f.startsWith('districts/'))
        .filter((f) => !['sw.js', '404.html', 'og.png'].includes(f) && !f.endsWith('.map'))
        // Fonts: only the woff2 Latin subsets. Others load on demand and are cached then.
        .filter((f) => !f.endsWith('.woff') && !/cyrillic|greek|vietnamese/.test(f))
        .sort();
      const precache = ['./', ...shell.filter((f) => f !== 'index.html'), 'index.html'];
      const id = Date.now().toString(36);
      writeFileSync(
        sw,
        readFileSync(sw, 'utf8').replace('__BUILD_ID__', id).replace('__PRECACHE__', JSON.stringify(precache)),
      );
    },
  };
}

/** Allow the GoatCounter image only when a site code is configured. */
function countCsp(code: string | undefined) {
  return {
    name: 'count-csp',
    transformIndexHtml(html: string) {
      if (!code || !/^[a-z0-9-]+$/i.test(code)) return html;
      return html.replace("img-src 'self' data:;", `img-src 'self' data: https://${code}.goatcounter.com;`);
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    countCsp(loadEnv(mode, import.meta.dirname, 'VITE_').VITE_GOATCOUNTER_CODE),
    pagesSpaFallback(),
    offlineServiceWorker(),
  ],
  base: '/votr/',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    // The page's security policy allows fonts from files only, never inlined.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') || file.endsWith('.woff') ? false : undefined),
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        // Card partners can put on their own pages. See docs/EMBED.md.
        embed: resolve(import.meta.dirname, 'embed.html'),
      },
    },
  },
  server: {
    host: true,
    port: 5173,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/main.tsx',
        'src/vite-env.d.ts',
        'src/**/*.test.ts',
        'src/**/*.test.tsx',
        'src/test/**',
      ],
      thresholds: {
        lines: 80,
        statements: 80,
        functions: 70,
        branches: 70,
      },
    },
  },
}));
