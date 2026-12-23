import { describe, expect, it } from 'vitest';
import { allBallotOffices, notCoveredForLocation, packFor } from './ballot';
import { MEASURE_CONTEST, ncsbeContestNameForOffice } from '../results/ballotContests';
import results from './results/ncsbe-mecklenburg-20261103.json';

describe('contests VOTR does not cover yet', () => {
  it('accounts for every contest the county reported, exactly once', () => {
    const covered = [...allBallotOffices().map(ncsbeContestNameForOffice), ...Object.values(MEASURE_CONTEST)];
    const missing = (packFor()!.file.notCovered ?? []).flatMap((n) => n.contests);
    const official = [...new Set(results.rows.map((r) => r.cnm))];
    expect([...covered, ...missing].sort()).toEqual(official.sort());
  });

  it('counts the seats under each heading', () => {
    for (const n of packFor()!.file.notCovered ?? []) {
      if (!n.someAreas) expect(n.contests.length, n.office).toBe(n.seats);
    }
  });

  it('covers the whole Mecklenburg ballot', () => {
    expect(notCoveredForLocation({ superiorCourt: '26A' })).toEqual({ contests: [], atLeast: 0 });
  });

  it('says when it cannot tell whether a voter has a Superior Court race', () => {
    const { contests, atLeast } = notCoveredForLocation({});
    expect(atLeast).toBe(0);
    expect(contests).toEqual([{ office: 'NC Superior Court Judge', seats: 1, someAreas: true }]);
  });
});
