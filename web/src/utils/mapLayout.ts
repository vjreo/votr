import { REGIONS, type Region } from '../data/stops';

/**
 * Where everything sits on the ballot map, in units of 1/390 of its width.
 * Ballots differ by address, so the road is laid out from the stops a voter has.
 */
export const MAP_WIDTH = 390;

export interface Placed {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tilt: number;
}
export interface MapLayout {
  stops: Placed[];
  regions: { id: Region; y: number; signY: number }[];
  pollsY: number;
  height: number;
}

const H = 140;
const NARROW = 112;
const WIDE = 230;
/** Room under a poster for its name. */
const GAP = 72;
const LEFT = 28;
const RIGHT = 250;
const TILTS = [-2, 2, -1.5, 1.5];

export function layoutMap(stops: { id: string; region: Region; wide?: boolean }[]): MapLayout {
  const placed: Placed[] = [];
  const regions: MapLayout['regions'] = [];
  let y = 0;
  let wides = 0;
  const tilt = () => TILTS[placed.length % TILTS.length];

  for (const region of REGIONS) {
    const here = stops.filter((s) => s.region === region);
    if (!here.length) continue;
    const top = y;
    regions.push({ id: region, y: top, signY: top + 26 });
    // A lone wide poster shares its row with the region's sign.
    let cursor = top + (here.length === 1 && here[0].wide ? 20 : 92);
    // The road snakes: each row starts on the side the last one ended.
    let leftFirst = true;
    for (let i = 0; i < here.length; ) {
      const s = here[i];
      if (s.wide) {
        const x = here.length === 1 || wides % 2 === 0 ? 138 : 24;
        wides += 1;
        placed.push({ id: s.id, x, y: cursor, w: WIDE, h: H, tilt: tilt() / 2 });
        cursor += H + GAP;
        i += 1;
        continue;
      }
      const pair = here[i + 1] && !here[i + 1].wide ? here[i + 1] : null;
      placed.push({ id: s.id, x: leftFirst ? LEFT : RIGHT, y: cursor, w: NARROW, h: H, tilt: tilt() });
      if (pair) {
        placed.push({ id: pair.id, x: leftFirst ? RIGHT : LEFT, y: cursor + 30, w: NARROW, h: H, tilt: tilt() });
        cursor += 30;
      }
      cursor += H + GAP;
      leftFirst = !leftFirst;
      i += pair ? 2 : 1;
    }
    y = cursor + 6;
  }
  return { stops: placed, regions, pollsY: y, height: y + 290 };
}

/** One curved piece of road per leg, so each can be drawn as driven or still ahead. */
export function roadLegs(layout: MapLayout): string[] {
  const middle = (p: Placed): [number, number] => [p.x + p.w / 2, p.y + p.h / 2];
  const pts: [number, number][] = [[layout.stops[0] ? middle(layout.stops[0])[0] : 195, 0], ...layout.stops.map(middle), [195, layout.pollsY + 230]];
  const n = (v: number) => Math.round(v);
  return pts.slice(0, -1).map((b, i) => {
    const a = pts[Math.max(i - 1, 0)];
    const c = pts[i + 1];
    const e = pts[Math.min(i + 2, pts.length - 1)];
    return `M${b[0]} ${b[1]}C${n(b[0] + (c[0] - a[0]) / 5)} ${n(b[1] + (c[1] - a[1]) / 5)} ${n(c[0] - (e[0] - b[0]) / 5)} ${n(c[1] - (e[1] - b[1]) / 5)} ${c[0]} ${c[1]}`;
  });
}

/** Where the guide stands: in the open space beside a stop. */
export function guideSpot(p: Placed): { x: number; y: number } {
  if (p.w < WIDE) return { x: 195, y: p.y + 34 };
  return { x: p.x > 100 ? 68 : 322, y: p.y + 34 };
}

export interface Tile {
  id: string;
  col: number;
  row: number;
  span: number;
}

/** Pack posters into the finished three-column frame. The polling place fills out the last row. */
export function packPosters(stops: { id: string; wide?: boolean }[], last: string): { tiles: Tile[]; rows: number } {
  const first = pack(stops, last);
  // A wide poster near the end can leave a hole. Hang it a little earlier until the frame is full.
  const at = stops.map((s) => !!s.wide).lastIndexOf(true);
  for (let to = at, tried = first; to >= 0; to -= 1) {
    if (tried.tiles.reduce((n, t) => n + t.span, 0) === tried.rows * 3) return tried;
    const order = stops.filter((_, i) => i !== at);
    order.splice(to - 1, 0, stops[at]);
    tried = pack(order, last);
  }
  return first;
}

function pack(stops: { id: string; wide?: boolean }[], last: string): { tiles: Tile[]; rows: number } {
  const taken: boolean[][] = [];
  const free = (r: number, c: number) => !taken[r]?.[c];
  const put = (id: string, span: number): Tile => {
    for (let r = 0; ; r += 1) {
      for (let c = 0; c + span <= 3; c += 1) {
        if (Array.from({ length: span }, (_, k) => free(r, c + k)).every(Boolean)) {
          taken[r] ??= [];
          for (let k = 0; k < span; k += 1) taken[r][c + k] = true;
          return { id, col: c, row: r, span };
        }
      }
    }
  };
  const tiles = stops.map((s) => put(s.id, s.wide ? 2 : 1));
  const rows = taken.length;
  const gaps = [0, 1, 2].filter((c) => rows > 0 && free(rows - 1, c));
  const touching = gaps.length > 0 && gaps.every((c, i) => i === 0 || c === gaps[i - 1] + 1);
  tiles.push(touching ? { id: last, col: gaps[0], row: rows - 1, span: gaps.length } : { id: last, col: 0, row: rows, span: 3 });
  return { tiles, rows: touching ? rows : rows + 1 };
}
