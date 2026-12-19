import type { Worker } from 'tesseract.js';
import type { CardTextReader, ReadingStage } from '../../application/ports/card-text-reader';
import type { ReadLine } from '../../domain/scan/card-scan';

/** Forme du résultat de Tesseract dont on se sert : blocs, paragraphes, lignes, mots. */
export interface TesseractPage {
  blocks:
    | {
        paragraphs: {
          lines: { text: string; words: { text: string; bbox: { x0: number; x1: number } }[] }[];
        }[];
      }[]
    | null;
}

/** Les lignes lues, avec la position de chaque mot. */
export function linesOfPage(page: TesseractPage): ReadLine[] {
  return (page.blocks ?? []).flatMap((block) =>
    block.paragraphs.flatMap((paragraph) =>
      paragraph.lines.map((line) => ({
        text: line.text.trim(),
        words: line.words.map((w) => ({ text: w.text, x0: w.bbox.x0, x1: w.bbox.x1 })),
      })),
    ),
  );
}

/** Une photo de téléphone (12 Mpx) ralentit la lecture sans l'améliorer : on la réduit. */
const MAX_SIDE = 3000;

async function downscale(image: Blob): Promise<Blob> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return image;
  const bitmap = await createImageBitmap(image);
  const ratio = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (ratio === 1) return image;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * ratio);
  canvas.height = Math.round(bitmap.height * ratio);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve(blob ?? image);
    }, 'image/png');
  });
}

type LoadTesseract = () => Promise<Pick<typeof import('tesseract.js'), 'createWorker'>>;

/**
 * Lecteur de texte Tesseract (licence Apache 2.0), chargé au premier scan seulement : moteur,
 * worker et données de l'anglais sont servis par l'appli (dossier `ocr/`), jamais par un autre
 * site. Le worker est gardé d'un scan à l'autre.
 */
export function createTesseractReader(
  assetsPath: string,
  load: LoadTesseract = () => import('tesseract.js'),
): CardTextReader {
  let worker: Promise<Worker> | null = null;
  let report: ((ratio: number, stage: ReadingStage) => void) | undefined;

  const getWorker = () =>
    (worker ??= load().then(({ createWorker }) =>
      // 1 : moteur LSTM seul, le plus juste ; données de l'anglais (noms anglais, chiffres,
      // codes d'extension), qui lisent aussi correctement les noms français.
      createWorker('eng', 1, {
        workerPath: `${assetsPath}worker.min.js`,
        corePath: assetsPath,
        langPath: assetsPath,
        workerBlobURL: false,
        gzip: true,
        logger: (m: { status: string; progress: number }) => {
          report?.(m.progress, m.status === 'recognizing text' ? 'lecture' : 'chargement');
        },
      }),
    ));

  return {
    async read(image, onProgress) {
      report = onProgress;
      try {
        const w = await getWorker();
        const { data } = await w.recognize(await downscale(image), {}, { blocks: true });
        return linesOfPage(data);
      } catch (error) {
        // Un lecteur qui n'a pas pu se charger sera recréé au prochain scan.
        worker = null;
        throw error;
      }
    },
  };
}
