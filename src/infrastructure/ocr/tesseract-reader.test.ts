import { describe, expect, it, vi } from 'vitest';
import { createTesseractReader, linesOfPage } from './tesseract-reader';

const page = {
  blocks: [
    {
      paragraphs: [
        {
          lines: [
            {
              text: ' Loup des Brumes \n',
              words: [
                { text: 'Loup', bbox: { x0: 10, x1: 50 } },
                { text: 'des', bbox: { x0: 55, x1: 80 } },
              ],
            },
          ],
        },
      ],
    },
  ],
};

describe('lecteur Tesseract', () => {
  it('rend les lignes lues avec la position des mots', () => {
    expect(linesOfPage(page)).toEqual([
      {
        text: 'Loup des Brumes',
        words: [
          { text: 'Loup', x0: 10, x1: 50 },
          { text: 'des', x0: 55, x1: 80 },
        ],
      },
    ]);
    expect(linesOfPage({ blocks: null })).toEqual([]);
  });

  it('se charge depuis l’appli au premier scan, une seule fois, et donne l’avancement', async () => {
    let logger: ((m: { status: string; progress: number }) => void) | undefined;
    const recognize = vi.fn(() => {
      logger?.({ status: 'recognizing text', progress: 0.5 });
      return Promise.resolve({ data: page });
    });
    const createWorker = vi.fn(
      (_lang: string, _oem: number, options: { logger: typeof logger }) => {
        logger = options.logger;
        logger?.({ status: 'loading language traineddata', progress: 0.3 });
        return Promise.resolve({ recognize });
      },
    );
    const load = vi.fn(() => Promise.resolve({ createWorker }));
    const reader = createTesseractReader('/compagnon-cards/ocr/', load as never);
    const onProgress = vi.fn();

    const lignes = await reader.read(new Blob(['photo']), onProgress);
    await reader.read(new Blob(['photo']));

    expect(lignes[0]?.text).toBe('Loup des Brumes');
    expect(load).toHaveBeenCalledTimes(1);
    expect(createWorker).toHaveBeenCalledWith(
      'eng',
      1,
      expect.objectContaining({
        workerPath: '/compagnon-cards/ocr/worker.min.js',
        corePath: '/compagnon-cards/ocr/',
        langPath: '/compagnon-cards/ocr/',
        workerBlobURL: false,
      }),
    );
    expect(onProgress).toHaveBeenCalledWith(0.3, 'chargement');
    expect(onProgress).toHaveBeenCalledWith(0.5, 'lecture');
  });

  it('se recharge au scan suivant si le chargement a échoué', async () => {
    const createWorker = vi
      .fn()
      .mockRejectedValueOnce(new Error('hors ligne'))
      .mockResolvedValue({ recognize: () => Promise.resolve({ data: page }) });
    const reader = createTesseractReader('/ocr/', () => Promise.resolve({ createWorker }));
    await expect(reader.read(new Blob(['photo']))).rejects.toThrow('hors ligne');
    await expect(reader.read(new Blob(['photo']))).resolves.toHaveLength(1);
    expect(createWorker).toHaveBeenCalledTimes(2);
  });
});
