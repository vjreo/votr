import { describe, expect, it } from 'vitest';
import {
  AMENDMENTS,
  CHARLOTTE_BONDS,
  DEADLINES,
  ELECTION,
  MECKLENBURG_2026,
  allCandidates,
  deadlinesFor,
  getCandidatesForLocation,
  houseDistrictsOnBallot,
  measuresForLocation,
} from './ballot';
import { COUNTY_MECKLENBURG, PLACE_CHARLOTTE, STATE_NC, inScope, isOcdId, scoped } from './jurisdiction';

describe('jurisdiction ids', () => {
  it('uses OCD-ID shaped ids', () => {
    for (const id of [STATE_NC, COUNTY_MECKLENBURG, PLACE_CHARLOTTE, ELECTION.jurisdictionId]) {
      expect(isOcdId(id), id).toBe(true);
    }
    expect(isOcdId('nc')).toBe(false);
    expect(isOcdId('ocd-division/country:us/state:NC')).toBe(false);
  });

  it('nests the county and the city under North Carolina', () => {
    expect(COUNTY_MECKLENBURG.startsWith(`${STATE_NC}/`)).toBe(true);
    expect(PLACE_CHARLOTTE.startsWith(`${STATE_NC}/`)).toBe(true);
  });
});

describe('ballot records', () => {
  it('stamp every candidate and measure with the election, state, and county', () => {
    const records = [...allCandidates(), ...AMENDMENTS, ...CHARLOTTE_BONDS];
    expect(records.length).toBeGreaterThan(20);
    for (const r of records) {
      expect(r.electionId, r.id).toBe(ELECTION.id);
      expect(r.stateId, r.id).toBe(STATE_NC);
      expect(r.countyId, r.id).toBe(COUNTY_MECKLENBURG);
    }
  });

  it('names who puts each measure on the ballot', () => {
    for (const m of AMENDMENTS) expect(m.jurisdictionId, m.id).toBe(STATE_NC);
    for (const m of CHARLOTTE_BONDS) expect(m.jurisdictionId, m.id).toBe(PLACE_CHARLOTTE);
  });

  it('returns no races for a county that has no pack yet', () => {
    const base = { district: 'NC-12' };
    expect(getCandidatesForLocation(base).length).toBeGreaterThan(0);
    expect(getCandidatesForLocation({ ...base, countyId: COUNTY_MECKLENBURG })).toEqual(getCandidatesForLocation(base));
    expect(getCandidatesForLocation({ ...base, countyId: `${STATE_NC}/county:cabarrus` })).toEqual([]);
  });

  it('keeps only records for the named election and county', () => {
    const other = { ...MECKLENBURG_2026, countyId: `${STATE_NC}/county:cabarrus` };
    const records = [...scoped(MECKLENBURG_2026, [{ id: 'a' }]), ...scoped(other, [{ id: 'b' }])];
    expect(inScope(records, { electionId: ELECTION.id, countyId: COUNTY_MECKLENBURG }).map((r) => r.id)).toEqual(['a']);
    expect(inScope(records, { electionId: 'nc-primary-2028', countyId: COUNTY_MECKLENBURG })).toEqual([]);
  });
});

describe('election and deadlines', () => {
  it('describes the election apart from its deadlines', () => {
    expect(ELECTION).toMatchObject({ id: 'nc-general-2026', date: '2026-11-03', type: 'general', jurisdictionId: STATE_NC });
  });

  it('builds Election Day from the election record and keeps date order', () => {
    const day = DEADLINES.filter((d) => d.name === 'Election Day');
    expect(day).toEqual([
      { electionId: ELECTION.id, name: 'Election Day', date: ELECTION.date, hours: ELECTION.pollHours, critical: true },
    ]);
    expect(DEADLINES.map((d) => d.date)).toEqual([...DEADLINES.map((d) => d.date)].sort());
    expect(DEADLINES.every((d) => d.electionId === ELECTION.id)).toBe(true);
  });

  it('leaves out deadlines that belong to another election', () => {
    const next = { ...ELECTION, id: 'nc-primary-2028', date: '2028-03-07', type: 'primary' as const };
    const list = deadlinesFor(next, [
      ...DEADLINES,
      { electionId: next.id, name: 'Voter Registration', date: '2028-02-09', critical: true },
    ]);
    expect(list.map((d) => [d.name, d.date])).toEqual([
      ['Voter Registration', '2028-02-09'],
      ['Election Day', '2028-03-07'],
    ]);
  });
});

describe('measures by location', () => {
  it('shows statewide questions everywhere and city bonds only inside the city', () => {
    const city = measuresForLocation({ countyId: COUNTY_MECKLENBURG, municipalityId: PLACE_CHARLOTTE });
    const town = measuresForLocation({ countyId: COUNTY_MECKLENBURG, municipalityId: null });
    expect(city.statewide.map((m) => m.id)).toEqual(AMENDMENTS.map((m) => m.id));
    expect(city.local.map((m) => m.id)).toEqual(CHARLOTTE_BONDS.map((m) => m.id));
    expect(town.statewide).toEqual(city.statewide);
    expect(town.local).toEqual([]);
  });

  it('shows nothing for a county that has no pack yet', () => {
    expect(measuresForLocation({ countyId: `${STATE_NC}/county:wake`, municipalityId: null })).toEqual({ statewide: [], local: [] });
  });

  it('lists the House districts that have a race', () => {
    expect([...houseDistrictsOnBallot()].sort()).toEqual(['NC-12', 'NC-14', 'NC-8']);
  });
});
