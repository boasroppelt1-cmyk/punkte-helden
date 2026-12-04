/** Lädt ein Bild, schneidet es quadratisch (Mitte) zu und verkleinert es auf `size` px. */
export async function fileToIcon(file: File, size = 192): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('Bild konnte nicht gelesen werden'));
      i.src = url;
    });
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - s) / 2;
    const sy = (img.naturalHeight - s) / 2;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, sx, sy, s, s, 0, 0, size, size);
    // PNG behält Transparenz (z. B. Sticker), Fotos werden als JPEG klein gehalten
    const png = /png|gif|webp|svg/.test(file.type);
    let out = png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.85);
    if (out.length > 120_000) out = c.toDataURL('image/jpeg', 0.75);
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}
