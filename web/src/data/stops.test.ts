import { describe, expect, it } from 'vitest';
import { ALL_MEASURES, allCandidates } from './ballot';
import { STOPS, stopIdFor, stopState } from './stops';
import { LOADED_RE } from './loadedWords';
import { layoutCity, layoutMap, roadLegs } from '../utils/mapLayout';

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

  it('says what the voter does at each stop: hires someone, or decides a question', () => {
    for (const s of STOPS) expect(s.hire, s.id).toMatch(s.officeId ? /^You hire (this person|these people) to / : /^You decide whether /);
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
      expect(roadLegs(layout)).toHaveLength(ballot.length + layout.regions.length + 1);
      layout.stops.forEach((a, i) => {
        expect(a.x >= 0 && a.x + a.w <= 390 && a.y >= 0 && a.y + a.h < layout.height).toBe(true);
        layout.stops.slice(i + 1).forEach((b) => expect(overlap(a, b), `${a.id} ${b.id}`).toBe(false));
      });
    }
  });

  it('points each piece of road at the stop it leads to', () => {
    const legs = roadLegs(layoutMap(STOPS));
    expect(legs[0].to).toBe(STOPS[0].id);
    expect(legs[legs.length - 1].to).toBe('polls');
  });

  it('gives every stop its own lot in the finished city, with the polls in front', () => {
    for (let n = 1; n <= STOPS.length; n += 1) {
      const { lots, width, height } = layoutCity(STOPS.slice(0, n).map((s) => s.id));
      expect(new Set(lots.map((l) => `${l.x},${l.y}`)).size).toBe(n + 2);
      expect(lots[0].id).toBe('home');
      expect(lots[n + 1].id).toBe('polls');
      for (const l of lots) expect(l.y <= lots[n + 1].y && l.x > 60 && l.x < width - 60 && l.y < height).toBe(true);
    }
  });
});
