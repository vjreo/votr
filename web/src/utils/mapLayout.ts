import { REGIONS, type Region } from '../data/stops';

/**
 * Where everything sits on the ballot map, in units of 1/390 of its width.
 * Ballots differ by address, so the road is laid out from the stops a voter has.
 *
 * The road follows the streets in streets.svg: it turns at every corner, left
 * then right, and drops LEG each time. It starts at the voter's front door. Each region gets a corner for its sign,
 * then one per stop.
 */
export const MAP_WIDTH = 390;
export const LEG = 121;
const LEFT = 90;
const RIGHT = 300;
/** A building's tap area: from its roof to the end of its label. */
const WIDTH = 156;
const ABOVE = 150;
const BELOW = 62;

export interface Placed {
  id: string;
  /** The corner this stop stands on. */
  cx: number;
  cy: number;
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface MapLayout {
  stops: Placed[];
  regions: { id: Region; x: number; y: number; height: number }[];
  /** The voter's front door, where the road starts. */
  home: { x: number; y: number };
  polls: { x: number; y: number };
  /** Every corner on the road. Region signs have no stop. */
  corners: { x: number; y: number; stop: string | null }[];
  height: number;
}

export function layoutMap(stops: { id: string; region: Region }[]): MapLayout {
  const corners: MapLayout['corners'] = [];
  const regions: MapLayout['regions'] = [];
  const placed: Placed[] = [];
  const corner = (stop: string | null) => {
    const at = { x: corners.length % 2 ? RIGHT : LEFT, y: LEG * (corners.length + 1), stop };
    corners.push(at);
    return at;
  };
  const home = corner(null);
  for (const region of REGIONS) {
    const here = stops.filter((s) => s.region === region);
    if (!here.length) continue;
    const sign = corner(null);
    regions.push({ id: region, x: sign.x, y: sign.y, height: (here.length + 1) * LEG });
    for (const s of here) {
      const { x, y } = corner(s.id);
      placed.push({ id: s.id, cx: x, cy: y, x: x - WIDTH / 2, y: y - ABOVE, w: WIDTH, h: ABOVE + BELOW });
    }
  }
  const polls = corner('polls');
  return { stops: placed, regions, home: { x: home.x, y: home.y }, polls: { x: polls.x, y: polls.y }, corners, height: polls.y + 130 };
}

export interface Leg {
  d: string;
  /** The stop this piece of road leads to. */
  to: string;
}

/** One piece of road per leg, so each can be drawn as driven or still ahead. */
export function roadLegs({ corners }: MapLayout): Leg[] {
  const nextStop = (i: number) => corners.slice(i).find((c) => c.stop)?.stop ?? 'polls';
  return corners.slice(1).map((c, i) => {
    const from = corners[i];
    return { d: `M${from.x} ${from.y}L${c.x} ${c.y}`, to: nextStop(i + 1) };
  });
}

/** Where the guide walks: on the last piece of road before a corner, and which way it faces. */
export function guideSpot(at: { x: number; y: number }): { x: number; y: number; flip: boolean } {
  const t = 0.4; // how far short of the corner
  const from = at.x === LEFT ? RIGHT : LEFT;
  return { x: at.x + (from - at.x) * t, y: at.y - LEG * t, flip: at.x === LEFT };
}

/** Where neighbors stand once a stop is visited: in the crook of the road, beside the corner. */
export function neighborSpots(at: { x: number; y: number }, count: number): { x: number; y: number }[] {
  const inward = at.x === LEFT ? 1 : -1;
  return Array.from({ length: count }, (_, i) => ({ x: at.x + inward * (98 + (i % 3) * 21 - (i > 2 ? 10 : 0)), y: at.y + [-6, 8, -2][i % 3] + (i > 2 ? 22 : 0) }));
}

/** A building's picture, and the point in it that stands on the middle of its lot. */
export const SPRITE = { w: 144, h: 196, x: 72, y: 150 };

/** The finished city: lots in units, three across then two, with the polls in front. */
export const LOT = { w: 148, d: 86 };
export interface Lot {
  id: string;
  x: number;
  y: number;
}
export interface City {
  /** Where the guide stands, beside the polls. */
  guide: { x: number; y: number; width: number; height: number };
  lots: Lot[];
  width: number;
  height: number;
  /** One neighbor per stop visited, standing in front of the polls. */
  crowd: { who: number; x: number; y: number; width: number; height: number }[];
}

export function layoutCity(stopIds: string[], visited = 0): City {
  const ids = ['home', ...stopIds];
  const lots: Lot[] = [];
  const width = LOT.w * 3 + 16;
  const top = 132;
  const add = (id: string, row: number, col: number) =>
    lots.push({ id, x: width / 2 + col * LOT.w, y: top + (row * LOT.d) / 2 });
  let row = 0;
  for (let i = 0; i < ids.length; row += 1) {
    const cols = row % 2 ? [-0.5, 0.5] : [-1, 0, 1];
    ids.slice(i, i + cols.length).forEach((id, c) => add(id, row, cols[c]));
    i += cols.length;
  }
  // The polls stand in the middle of the next three-lot row.
  const last = row + (row % 2);
  add('polls', last, 0);
  const polls = lots[lots.length - 1];
  const guide = { x: polls.x - 150, y: polls.y - 58, width: 88, height: 92.4 };
  const perRow = 8;
  const crowd = Array.from({ length: visited }, (_, i) => {
    const inRow = Math.min(perRow, visited - Math.floor(i / perRow) * perRow);
    const step = (width - 40) / perRow;
    const row = Math.floor(i / perRow);
    return { who: i + row * 3, x: width / 2 + ((i % perRow) - (inRow - 1) / 2) * step - 23 + (row % 2 ? 9 : -9), y: polls.y + 14 + row * 40 + (i % 2) * 7, width: 46, height: 56.2 };
  });
  const front = Math.ceil(visited / perRow);
  return { lots, guide, crowd, width, height: polls.y + LOT.d / 2 + 14 + (front && 10 + front * 30) };
}
