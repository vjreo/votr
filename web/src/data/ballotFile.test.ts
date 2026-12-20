import { describe, expect, it } from 'vitest';
import { validateBallotFile } from './ballotFile';
import { BALLOT_PACKS } from './ballot';
import meck from './ballots/nc-general-2026/mecklenburg.json';

const clone = () => JSON.parse(JSON.stringify(meck));

describe('ballot packs', () => {
  it('every bundled pack is valid', () => {
    expect(BALLOT_PACKS.length).toBeGreaterThan(0);
    for (const p of BALLOT_PACKS) expect(validateBallotFile(p.file)).toEqual([]);
  });

  it('one pack per election and county', () => {
    const keys = BALLOT_PACKS.map((p) => `${p.file.election.id}|${p.file.scope.countyId}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('every pack is for the same bundled election', () => {
    expect(new Set(BALLOT_PACKS.map((p) => p.file.election.id)).size).toBe(1);
  });
});

describe('validateBallotFile', () => {
  it('rejects a position without an https source', () => {
    const f = clone();
    f.candidateGroups[0].candidates[0].positions[0].source = 'http://example.org';
    expect(validateBallotFile(f).join('\n')).toMatch(/positions\[0\].*https source/);
  });

  it('rejects duplicate ids across candidates and measures', () => {
    const f = clone();
    f.measures[0].id = f.candidateGroups[0].candidates[0].id;
    expect(validateBallotFile(f).join('\n')).toMatch(/duplicate id/);
  });

  it('rejects listing Election Day as a deadline', () => {
    const f = clone();
    f.deadlines.push({ electionId: f.election.id, name: 'Election Day', date: f.election.date, critical: true });
    expect(validateBallotFile(f).join('\n')).toMatch(/Election Day comes from the election record/);
  });

  it('rejects an unknown group id and a county outside the state', () => {
    const f = clone();
    f.candidateGroups[0].id = 'mayor';
    f.scope.countyId = 'ocd-division/country:us/state:sc/county:york';
    const errors = validateBallotFile(f).join('\n');
    expect(errors).toMatch(/candidateGroups\[0\]: id must match/);
    expect(errors).toMatch(/county inside scope.stateId/);
  });

  it('rejects a measure with one choice or no source', () => {
    const f = clone();
    f.measures[0].choices = ['For'];
    f.measures[0].sources = [];
    const errors = validateBallotFile(f).join('\n');
    expect(errors).toMatch(/at least two choices/);
    expect(errors).toMatch(/at least one source/);
  });

  it('rejects a scope that does not match the election', () => {
    const f = clone();
    f.scope.electionId = 'nc-primary-2028';
    expect(validateBallotFile(f)).toContain('scope.electionId: must match election.id');
  });
});
