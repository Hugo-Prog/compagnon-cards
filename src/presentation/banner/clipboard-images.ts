/*
 * Images collées depuis le presse-papiers. Deux chemins : l'API du presse-papiers, quand le
 * navigateur la permet (un bouton « Coller une image »), et l'évènement « coller » d'une zone
 * où l'on colle soi-même (appui long puis « Coller » sur téléphone, Ctrl+V sur ordinateur).
 */

/**
 * Lit les images du presse-papiers. Null si le navigateur ne le permet pas ou le refuse ;
 * une liste vide s'il n'y a pas d'image.
 */
export async function readClipboardImages(): Promise<Blob[] | null> {
  const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
  if (typeof clipboard?.read !== 'function') return null;
  try {
    const items = await clipboard.read();
    const images: Blob[] = [];
    for (const item of items) {
      const type = item.types.find((t) => t.startsWith('image/'));
      if (type) images.push(await item.getType(type));
    }
    return images;
  } catch {
    return null;
  }
}

/** Les images d'un évènement « coller ». */
export function imagesFromPaste(data: DataTransfer | null): File[] {
  if (!data) return [];
  return [...data.files].filter((f) => f.type.startsWith('image/'));
}
