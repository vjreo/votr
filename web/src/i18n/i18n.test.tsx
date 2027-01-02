import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectLang, t } from './index';
import { en, es, ISSUES_ES, MEASURE_SHORT_NAMES_ES, DEADLINES_ES, STOPS_ES } from './strings';
import { STOPS } from '../data/stops';
import { ISSUES } from '../data/issues';
import { DEADLINES, allMeasureIds } from '../data/ballot';

describe('language', () => {
  it('uses a saved choice first, then the browser language', () => {
    expect(detectLang('es', ['en-US'])).toBe('es');
    expect(detectLang('en', ['es-MX'])).toBe('en');
    expect(detectLang(null, ['es-MX', 'en'])).toBe('es');
    expect(detectLang(null, ['en-US'])).toBe('en');
    expect(detectLang('fr', undefined)).toBe('en');
  });

  it('fills placeholders', () => {
    expect(t('decidedCount', { n: 3, total: 18 }, 'en')).toBe('3 of 18 decided');
    expect(t('decidedCount', { n: 3, total: 18 }, 'es')).toBe('3 de 18 decididos');
  });

  it('has Spanish for every English string', () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      if (key === 'contentInEnglish') continue;
      expect(es[key], key).toBeTruthy();
    }
    // Placeholders match, so no {name} is left unfilled in Spanish.
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      expect(vars(es[key]), key).toEqual(vars(en[key]));
    }
  });

  it('has Spanish for every issue card, measure short name, and deadline', () => {
    for (const issue of ISSUES) expect(ISSUES_ES[issue.id], issue.id).toBeTruthy();
    for (const id of allMeasureIds()) expect(MEASURE_SHORT_NAMES_ES[id], id).toBeTruthy();
    for (const stop of STOPS) expect(STOPS_ES[stop.id], stop.id).toBeTruthy();
    for (const d of DEADLINES) expect(DEADLINES_ES[d.name], d.name).toBeTruthy();
  });
});

describe('the app in Spanish', () => {
  afterEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('shows the front door in Spanish when Spanish is saved', async () => {
    localStorage.setItem('votr_lang', 'es');
    vi.resetModules();
    const { default: App } = await import('../App');
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Tu boleta tiene más de lo que crees.' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View in English' })).toBeInTheDocument();
    expect(screen.getByText(/están en inglés/)).toBeInTheDocument();
  });
});
