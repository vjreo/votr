import { describe, expect, it } from 'vitest';
import { ALL_MEASURES, allCandidates } from './ballot';
import { STOPS, stopIdFor, stopState } from './stops';
import { LOADED_RE } from './loadedWords';
import { layoutMap, packPosters, roadLegs } from '../utils/mapLayout';

describe('map stops', () => {
  it('has a stop for every office and question VOTR covers', () => {
    for (const { office } of allCandidates()) expect(stopIdFor({ office }), office).toBeTruthy();
    for (const m of ALL_MEASURES) expect(stopIdFor({ measureType: m.type }), m.id).toBeTruthy();
  });

  it('asks one quick question per stop, with one right answer and a reply to each', () => {
    for (const s of STOPS) {
      expect(s.quiz.answers.filter((a) => a.right), s.id).toHaveLength(1);
      for (const a of s.quiz.answers) {
        expect(a.reply, s.id).toBeTruthy();
        expect(`${s.quiz.question} ${a.text} ${a.reply}`, s.id).not.toMatch(LOADED_RE);
      }
    }
  });

  it('never names a candidate or a party in a quick question', () => {
    const quiz = JSON.stringify(STOPS.map((s) => s.quiz));
    expect(quiz).not.toMatch(/Democrat|Republican|Libertarian/);
    for (const c of allCandidates()) expect(quiz).not.toContain(c.name);
  });

  it('treats an undecided visit as a visit', () => {
    expect(stopState(undefined, 0, 2)).toBe('open');
    expect(stopState('flagged', 1, 2)).toBe('flagged');
    expect(stopState('flagged', 2, 2)).toBe('done');
  });
});

describe('map layout', () => {
  const overlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  it('keeps every stop on the map and apart from the others, whatever the ballot', () => {
    for (const ballot of [STOPS, STOPS.slice(1), STOPS.filter((_, i) => i % 2), STOPS.slice(-1)]) {
      const layout = layoutMap(ballot);
      expect(layout.stops).toHaveLength(ballot.length);
      expect(roadLegs(layout)).toHaveLength(ballot.length + 1);
      layout.stops.forEach((a, i) => {
        expect(a.x >= 0 && a.x + a.w <= 390 && a.y + a.h < layout.pollsY).toBe(true);
        layout.stops.slice(i + 1).forEach((b) => expect(overlap(a, b), `${a.id} ${b.id}`).toBe(false));
      });
    }
  });

  it('packs the finished frame with no gaps', () => {
    for (const ballot of [STOPS, STOPS.slice(1), STOPS.slice(2), STOPS.slice(0, 5), STOPS.filter((s) => s.id !== 'superior-court')]) {
      const { tiles, rows } = packPosters(ballot, 'polls');
      expect(tiles).toHaveLength(ballot.length + 1);
      expect(tiles.reduce((n, t) => n + t.span, 0)).toBe(rows * 3);
    }
  });
});
