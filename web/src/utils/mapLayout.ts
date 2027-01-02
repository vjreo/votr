import { REGIONS, type Region } from '../data/stops';

/**
 * Where everything sits on the ballot map, in units of 1/390 of its width.
 * Ballots differ by address, so the road is laid out from the stops a voter has.
 *
 * The road follows the streets in streets.svg: it turns at every corner, left
 * then right, and drops LEG each time. Each region gets a corner for its sign,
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
  return { stops: placed, regions, polls: { x: polls.x, y: polls.y }, corners, height: polls.y + 130 };
}

export interface Leg {
  d: string;
  /** The stop this piece of road leads to. */
  to: string;
}

/** One piece of road per leg, so each can be drawn as driven or still ahead. */
export function roadLegs({ corners }: MapLayout): Leg[] {
  const nextStop = (i: number) => corners.slice(i).find((c) => c.stop)?.stop ?? 'polls';
  return corners.map((c, i) => {
    const from = corners[i - 1] ?? { x: RIGHT, y: 0 };
    return { d: `M${from.x} ${from.y}L${c.x} ${c.y}`, to: nextStop(i) };
  });
}

/** Where the car is: on the last piece of road before a stop, and which way it points. */
export function carSpot(at: { x: number; y: number }): { x: number; y: number; flip: boolean } {
  return { x: (LEFT + RIGHT) / 2, y: at.y - LEG / 2, flip: at.x === LEFT };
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
}

export function layoutCity(ids: string[]): City {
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
  return { lots, guide, width, height: top + (last * LOT.d) / 2 + LOT.d / 2 + 14 };
}
