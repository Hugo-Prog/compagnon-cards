/**
 * Réduit une photo avant de la garder : 1600 pixels de côté au plus, en WebP (ou JPEG si le
 * navigateur ne sait pas faire de WebP). Une photo de téléphone passe de plusieurs Mo à quelques
 * centaines de Ko. Sans de quoi la redessiner (ou en cas d'erreur), l'image est gardée telle quelle.
 */
export async function shrinkImage(file: Blob, maxSide = 1600): Promise<Blob> {
  if (typeof createImageBitmap !== 'function') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const encode = (type: string) =>
      new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, type, 0.85);
      });
    let small = await encode('image/webp');
    if (small?.type !== 'image/webp') small = await encode('image/jpeg');
    return small && small.size < file.size ? small : file;
  } catch {
    return file;
  }
}
