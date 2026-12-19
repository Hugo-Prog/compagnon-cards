import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Plugin } from 'vite';
import type { VitePWAOptions } from 'vite-plugin-pwa';

const require = createRequire(import.meta.url);

/**
 * Fichiers du lecteur de texte (Tesseract.js, licence Apache 2.0), servis par l'appli dans
 * `ocr/` : la CSP n'autorise aucun autre site, et l'appli doit marcher hors ligne. Ils viennent
 * de node_modules au moment du build : rien de binaire n'est rangé dans le dépôt.
 *
 * - le worker ;
 * - le moteur, en trois variantes (le navigateur charge celle que permet le processeur) ;
 * - les données de lecture de l'anglais (modèle « best_int », environ 3 Mo).
 */
export const OCR_FILES: Record<string, string> = {
  'worker.min.js': 'tesseract.js/dist/worker.min.js',
  'tesseract-core-lstm.wasm.js': 'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js': 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-relaxedsimd-lstm.wasm.js':
    'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
  'eng.traineddata.gz': '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
};

const read = (name: string) => readFileSync(require.resolve(OCR_FILES[name] ?? ''));

/** Copie les fichiers du lecteur dans le build, et les sert en développement. */
export function ocrAssets(): Plugin {
  return {
    name: 'compagnon-cards:ocr',
    configureServer(server) {
      const prefix = `${server.config.base}ocr/`;
      server.middlewares.use((req, res, next) => {
        const name = req.url?.startsWith(prefix) ? req.url.slice(prefix.length) : undefined;
        if (name === undefined || !(name in OCR_FILES)) {
          next();
          return;
        }
        res.setHeader(
          'Content-Type',
          name.endsWith('.js') ? 'text/javascript' : 'application/octet-stream',
        );
        res.end(read(name));
      });
    },
    generateBundle() {
      for (const name of Object.keys(OCR_FILES)) {
        this.emitFile({ type: 'asset', fileName: `ocr/${name}`, source: read(name) });
      }
    },
  };
}

type RuntimeCaching = NonNullable<NonNullable<VitePWAOptions['workbox']>['runtimeCaching']>[number];

/** Fichiers du lecteur gardés en « cache d'abord » par le service worker, après le premier scan. */
export const OCR_RUNTIME_CACHING: RuntimeCaching = {
  urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.includes('/ocr/'),
  handler: 'CacheFirst',
  options: { cacheName: 'compagnon-lecteur-texte', cacheableResponse: { statuses: [200] } },
};
