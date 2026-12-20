import { describe, expect, it } from 'vitest';
import { CHANGELOG, correctionUrl, formatChangelogDate } from './trust';
import { LOADED_WORDS } from './loadedWords';

describe('trust', () => {
  it('prefills the correction form with the item', () => {
    const url = new URL(correctionUrl('Roy Cooper'));
    expect(url.origin + url.pathname).toBe('https://github.com/vjreo/votr/issues/new');
    expect(url.searchParams.get('template')).toBe('correction.yml');
    expect(url.searchParams.get('title')).toBe('Correction: Roy Cooper');
    expect(url.searchParams.get('item')).toBe('Roy Cooper');
    expect(new URL(correctionUrl()).searchParams.get('title')).toBeNull();
  });

  it('keeps the changelog newest first with real dates', () => {
    const dates = CHANGELOG.map((e) => e.date);
    expect([...dates].sort().reverse()).toEqual(dates);
    dates.forEach((d) => expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/));
    expect(formatChangelogDate('2026-12-19')).toBe('December 19, 2026');
  });

  it('writes the changelog without loaded words', () => {
    const text = CHANGELOG.map((e) => e.text.toLowerCase()).join(' ');
    LOADED_WORDS.forEach((w) => expect(text).not.toMatch(new RegExp(`\\b${w}\\b`, 'i')));
  });
});
