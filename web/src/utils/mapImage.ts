import type { Tile } from './mapLayout';

/**
 * The finished map as a picture, drawn on the device. It holds posters, the
 * county and the year: no address, no picks.
 */
export interface ImageTile extends Tile {
  src: string;
  faded: boolean;
}

const COL = 320;
const ROW = 400;
const GAP = 14;
const EDGE = 44;
const BAR = 104;

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });
}

export async function drawMapImage(tiles: ImageTile[], title: string, year: string): Promise<Blob> {
  const rows = Math.max(...tiles.map((t) => t.row)) + 1;
  const canvas = document.createElement('canvas');
  canvas.width = EDGE * 2 + COL * 3 + GAP * 2;
  canvas.height = EDGE * 2 + BAR + rows * (ROW + GAP);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#5b3520';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#fff6dc';
  ctx.fillRect(EDGE - GAP, EDGE - GAP, canvas.width - (EDGE - GAP) * 2, canvas.height - (EDGE - GAP) * 2);
  ctx.fillStyle = '#1d4636';
  ctx.fillRect(EDGE, EDGE, canvas.width - EDGE * 2, BAR);
  ctx.font = "64px Ranchers, sans-serif";
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f7cb63';
  ctx.fillText(title, EDGE + 32, EDGE + BAR / 2);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff6dc';
  ctx.fillText(year, canvas.width - EDGE - 32, EDGE + BAR / 2);

  const images = await Promise.all(tiles.map((t) => load(t.src)));
  tiles.forEach((t, i) => {
    const img = images[i];
    const w = COL * t.span + GAP * (t.span - 1);
    const scale = Math.max(w / img.width, ROW / img.height);
    const sw = w / scale;
    const sh = ROW / scale;
    const x = EDGE + t.col * (COL + GAP);
    const y = EDGE + BAR + GAP + t.row * (ROW + GAP);
    ctx.globalAlpha = t.faded ? 0.3 : 1;
    ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, ROW);
  });
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('blob'))), 'image/jpeg', 0.88),
  );
}

/** The phone's share sheet when it takes pictures, else a download. */
export async function shareMapImage(blob: Blob): Promise<'shared' | 'saved'> {
  const file = new File([blob], 'my-ballot-map.jpg', { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    await nav.share({ files: [file] });
    return 'shared';
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'saved';
}
