import a from '../assets/city/neighbor-1.svg';
import b from '../assets/city/neighbor-2.svg';
import c from '../assets/city/neighbor-3.svg';
import d from '../assets/city/neighbor-4.svg';
import e from '../assets/city/neighbor-5.svg';
import f from '../assets/city/neighbor-6.svg';
import g from '../assets/city/neighbor-7.svg';
import h from '../assets/city/neighbor-8.svg';

const NEIGHBORS = [a, b, c, d, e, f, g, h];

/** The same neighbor every time for the same number. Decoration only. */
export const neighbor = (i: number) => NEIGHBORS[i % NEIGHBORS.length];
