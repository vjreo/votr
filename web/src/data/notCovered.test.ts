import { describe, expect, it } from 'vitest';
import { allBallotOffices, notCoveredForLocation, packFor } from './ballot';
import { MEASURE_CONTEST, ncsbeContestNameForOffice } from '../results/ballotContests';
import results from './results/ncsbe-mecklenburg-20261103.json';

describe('contests VOTR does not cover yet', () => {
  it('accounts for every contest the county reported, exactly once', () => {
    const covered = [...allBallotOffices().map(ncsbeContestNameForOffice), ...Object.values(MEASURE_CONTEST)];
    const missing = packFor()!.file.notCovered!.flatMap((n) => n.contests);
    const official = [...new Set(results.rows.map((r) => r.cnm))];
    expect([...covered, ...missing].sort()).toEqual(official.sort());
  });

  it('counts the seats under each heading', () => {
    for (const n of packFor()!.file.notCovered!) {
      if (!n.someAreas) expect(n.contests.length, n.office).toBe(n.seats);
    }
  });

  it('does not count district races it cannot place', () => {
    const { contests, atLeast } = notCoveredForLocation({});
    expect(atLeast).toBe(12);
    expect(contests.filter((c) => c.someAreas).map((c) => c.office)).toEqual([
      'NC Superior Court Judge',
      'NC House',
      'Mecklenburg County Commission',
    ]);
  });
});
