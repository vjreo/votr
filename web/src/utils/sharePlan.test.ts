import { describe, expect, it } from 'vitest';
import { decodePlan, encodePlan, planLink, shareableLocation } from './sharePlan';
import { COUNTY_MECKLENBURG, PLACE_CHARLOTTE } from '../data/jurisdiction';
import { ELECTION } from '../data/ballot';
import type { UserLocation } from './storage';

const loc: UserLocation = {
  address: '600 E 4th St, Charlotte, NC 28202',
  zip: '28202',
  countyId: COUNTY_MECKLENBURG,
  municipalityId: PLACE_CHARLOTTE,
  district: 'NC-12',
  ncSenate: '40',
  place: 'Charlotte',
  lookupSource: 'address',
};
const picks = {
  candidatePicks: [{ candidateId: 'c1', leaning: 'likely' as const, timestamp: 1 }],
  measurePicks: [{ measureId: 'm1', leaning: 'against' as const, timestamp: 1 }],
};

describe('share a plan as a link', () => {
  it('round-trips picks and districts', () => {
    const plan = decodePlan(encodePlan(loc, picks), ELECTION.id, 5);
    expect(plan?.location.district).toBe('NC-12');
    expect(plan?.location.municipalityId).toBe(PLACE_CHARLOTTE);
    expect(plan?.picks.candidatePicks).toEqual([{ candidateId: 'c1', leaning: 'likely', timestamp: 5 }]);
    expect(plan?.picks.measurePicks).toEqual([{ measureId: 'm1', leaning: 'against', timestamp: 5 }]);
  });

  it('never puts the street address or ZIP in the link', () => {
    const hash = encodePlan(loc, picks);
    const b64 = hash.slice(6).replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    expect(json).not.toContain('600 E 4th');
    expect(json).not.toContain('28202');
    expect(shareableLocation(loc).address).toBe('Charlotte');
  });

  it('ignores junk, other elections, and bad leanings', () => {
    expect(decodePlan('#plan=not-base64!!')).toBeNull();
    expect(decodePlan('#other')).toBeNull();
    expect(decodePlan(encodePlan(loc, picks, 'nc-primary-2028'))).toBeNull();
    const bad = encodePlan(loc, { candidatePicks: [{ candidateId: 'c1', leaning: 'yes' as never, timestamp: 1 }], measurePicks: [] });
    expect(decodePlan(bad)?.picks.candidatePicks).toEqual([]);
  });

  it('builds the link on the page URL without an old fragment', () => {
    expect(planLink(loc, picks, 'https://vjreo.github.io/votr/#old')).toMatch(/^https:\/\/vjreo\.github\.io\/votr\/#plan=/);
  });
});
