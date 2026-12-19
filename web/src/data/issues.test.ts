import { describe, expect, it } from 'vitest';
import { ISSUES, MEASURE_SHORT_NAMES, sortByIssues } from './issues';
import { OFFICES, MEASURES } from './offices';
import { LOADED_RE } from './loadedWords';
import { sanitizeIssues } from '../utils/storage';

describe('issues', () => {
  it('points only at offices and measures that exist', () => {
    for (const issue of ISSUES) {
      for (const id of issue.officeIds) expect(OFFICES[id], `${issue.id} → ${id}`).toBeDefined();
      for (const id of issue.measureIds) expect(MEASURES[id], `${issue.id} → ${id}`).toBeDefined();
    }
    for (const id of Object.keys(MEASURE_SHORT_NAMES)) expect(MEASURES[id]).toBeDefined();
  });

  it('names topics, not positions, in neutral words', () => {
    for (const issue of ISSUES) {
      expect(`${issue.name} ${issue.blurb}`).not.toMatch(LOADED_RE);
      expect(`${issue.name} ${issue.blurb}`).not.toMatch(/\b(should|must|more|less|cut|raise|ban)\b/i);
    }
    for (const office of Object.values(OFFICES)) {
      if (office.hook) expect(office.hook).not.toMatch(LOADED_RE);
    }
  });

  it('puts items touching more issues first and keeps ballot order on ties', () => {
    const sorted = sortByIssues(
      ['courts', 'safety'],
      [
        { office: 'NC Supreme Court Seat 01', officeId: 'nc-supreme' },
        { office: 'District Attorney (District 26)', officeId: 'meck-da' },
        { office: 'Mecklenburg Sheriff', officeId: 'meck-sheriff' },
        { office: 'U.S. Senate', officeId: 'us-senate' },
      ],
      []
    );
    expect(sorted.map((s) => s.key)).toEqual([
      'District Attorney (District 26)',
      'NC Supreme Court Seat 01',
      'Mecklenburg Sheriff',
    ]);
  });

  it('returns nothing when no issues are chosen', () => {
    expect(sortByIssues([], [{ office: 'U.S. Senate', officeId: 'us-senate' }], ['clt-bonds-housing-2026'])).toEqual([]);
  });

  it('drops unknown or repeated issue ids from storage', () => {
    expect(sanitizeIssues(['housing', 'nope', 'housing', 3])).toEqual(['housing']);
    expect(sanitizeIssues(undefined)).toBeNull();
    expect(sanitizeIssues([])).toEqual([]);
  });
});
