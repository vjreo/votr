import { neighbor } from './neighbors';
import { layoutCity, LOT, SPRITE } from './mapLayout';

/**
 * The finished city as a picture, drawn on the device. It holds buildings, the
 * county and the year: no address, no picks.
 */
export interface ImageStop {
  id: string;
  src: string;
  pale: boolean;
}

const SCALE = 2.6;
const EDGE = 44;
const BAR = 120;
const FONT = "'Plus Jakarta Sans Variable', sans-serif";

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });
}

export async function drawMapImage(stops: ImageStop[], own: { home: string; polls: string; guide: string }, text: { title: string; year: string; line: string }): Promise<Blob> {
  const { lots, guide, crowd, width, height } = layoutCity(stops.map((s) => s.id), stops.filter((s) => !s.pale).length);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(EDGE * 2 + width * SCALE);
  canvas.height = Math.round(EDGE * 2 + BAR * 2 + height * SCALE);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#dde5e8';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textBaseline = 'middle';
  ctx.font = `800 58px ${FONT}`;
  ctx.fillStyle = '#1e2a36';
  ctx.fillText(text.title, EDGE + 12, EDGE + BAR / 2);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0a5a54';
  ctx.fillText(text.year, canvas.width - EDGE - 12, EDGE + BAR / 2);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#1e2a36';
  ctx.fillText(text.line, canvas.width / 2, canvas.height - EDGE - BAR / 2, canvas.width - EDGE * 2);

  const byId = new Map(stops.map((s) => [s.id, s]));
  const images = await Promise.all(lots.map((l) => load(byId.get(l.id)?.src ?? (l.id === 'home' ? own.home : own.polls))));
  ctx.translate(EDGE, EDGE + BAR);
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = '#f4f7f7';
  for (const { x, y } of lots) {
    ctx.beginPath();
    ctx.moveTo(x, y - LOT.d / 2 + 3);
    ctx.lineTo(x + LOT.w / 2 - 5, y);
    ctx.lineTo(x, y + LOT.d / 2 - 3);
    ctx.lineTo(x - LOT.w / 2 + 5, y);
    ctx.fill();
  }
  lots.forEach((l, i) => {
    // Stops not visited yet stay faint.
    ctx.globalAlpha = byId.get(l.id)?.pale ? 0.3 : 1;
    ctx.drawImage(images[i], l.x - SPRITE.x, l.y - SPRITE.y, SPRITE.w, SPRITE.h);
  });
  ctx.globalAlpha = 1;
  ctx.drawImage(await load(own.guide), guide.x, guide.y, guide.width, guide.height);
  const people = await Promise.all(crowd.map((at) => load(neighbor(at.who))));
  crowd.forEach((at, i) => ctx.drawImage(people[i], at.x, at.y, at.width, at.height));
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('blob'))), 'image/jpeg', 0.9),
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
