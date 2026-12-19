import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ballotKey, clearAllData, loadData, picksFor, saveData, type StoredData } from './storage';
import { COUNTY_MECKLENBURG, PLACE_CHARLOTTE } from '../data/jurisdiction';
import { charlotteLocation } from '../test/fixtures';

const KEY = ballotKey(charlotteLocation);
const WAKE = 'ocd-division/country:us/state:nc/county:wake';
const wakeLocation = { ...charlotteLocation, address: '1 Fayetteville St, 27601', countyId: WAKE, municipalityId: null };

describe('on-device storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('starts empty when nothing is stored', () => {
    const data = loadData();
    expect(data.location).toBeNull();
    expect(data.ballots).toEqual({});
    expect(picksFor(data.ballots, data.location)).toEqual({ candidatePicks: [], measurePicks: [] });
  });

  it('writes only to votr_data and never posts the payload', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response());
    saveData({
      location: charlotteLocation,
      ballots: {
        [KEY]: {
          candidatePicks: [{ candidateId: 'x', leaning: 'likely', timestamp: 1 }],
          measurePicks: [{ measureId: 'y', leaning: 'for', timestamp: 2 }],
        },
      },
    });

    expect(Object.keys(localStorage)).toEqual(['votr_data']);
    const stored = JSON.parse(localStorage.getItem('votr_data')!) as StoredData;
    expect(stored.location?.address).toBe(charlotteLocation.address);
    expect(stored.ballots[KEY].candidatePicks[0].leaning).toBe('likely');
    expect(stored.lastUpdated).toBeGreaterThan(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('merges partial updates and reloads them', () => {
    saveData({ location: charlotteLocation });
    saveData({ ballots: { [KEY]: { candidatePicks: [{ candidateId: 'a', leaning: 'considering', timestamp: 9 }], measurePicks: [] } } });
    const data = loadData();
    expect(data.location?.district).toBe('NC-14');
    expect(picksFor(data.ballots, data.location).candidatePicks).toHaveLength(1);
  });

  it('keeps picks per county and election', () => {
    const meck = { candidatePicks: [{ candidateId: 'a', leaning: 'likely' as const, timestamp: 1 }], measurePicks: [] };
    const wake = { candidatePicks: [], measurePicks: [{ measureId: 'b', leaning: 'for' as const, timestamp: 2 }] };
    saveData({ location: wakeLocation, ballots: { [KEY]: meck, [ballotKey(wakeLocation)]: wake } });
    const data = loadData();
    expect(KEY).toBe(`nc-general-2026|${COUNTY_MECKLENBURG}`);
    expect(ballotKey(wakeLocation)).not.toBe(KEY);
    expect(picksFor(data.ballots, data.location)).toEqual(wake);
    expect(picksFor(data.ballots, charlotteLocation)).toEqual(meck);
    expect(picksFor(data.ballots, { ...wakeLocation, countyId: `${WAKE}x` })).toEqual({ candidatePicks: [], measurePicks: [] });
    expect(ballotKey(charlotteLocation, 'nc-primary-2028')).not.toBe(KEY);
  });

  it('moves picks saved before counties existed onto the Mecklenburg 2026 ballot', () => {
    localStorage.setItem(
      'votr_data',
      JSON.stringify({
        location: { address: '1 Main', district: 'NC-12', isCharlotte: true },
        candidatePicks: [
          { candidateId: 'ok', leaning: 'likely', timestamp: 1 },
          { candidateId: 'bad', leaning: 'vote', timestamp: 2 },
        ],
        measurePicks: 'nope',
        lastUpdated: 3,
      })
    );
    const data = loadData();
    expect(data.location).toMatchObject({ countyId: COUNTY_MECKLENBURG, municipalityId: PLACE_CHARLOTTE, district: 'NC-12' });
    expect(data.ballots).toEqual({
      [KEY]: { candidatePicks: [{ candidateId: 'ok', leaning: 'likely', timestamp: 1 }], measurePicks: [] },
    });
  });

  it('drops a location that cannot be shown', () => {
    const bad = [
      { address: '1 Main', district: 'District 6', isCharlotte: true },
      { address: '1 Main', district: null },
      { address: '1 Main', district: null, countyId: 'wake', municipalityId: null },
      { address: '1 Main', district: null, countyId: COUNTY_MECKLENBURG, municipalityId: 'charlotte' },
      { address: ' ', district: null, isCharlotte: false },
    ];
    for (const location of bad) {
      localStorage.setItem('votr_data', JSON.stringify({ location, ballots: { [KEY]: 'nope' } }));
      const data = loadData();
      expect(data.location, JSON.stringify(location)).toBeNull();
      expect(data.ballots).toEqual({});
    }
  });

  it('keeps an unmatched U.S. House district instead of dropping the location', () => {
    localStorage.setItem(
      'votr_data',
      JSON.stringify({ location: { address: '1 Main', district: null, isCharlotte: false }, lastUpdated: 4 })
    );
    expect(loadData().location).toMatchObject({ district: null, municipalityId: null });
  });

  it('clears the device key', () => {
    saveData({ location: charlotteLocation });
    clearAllData();
    expect(localStorage.getItem('votr_data')).toBeNull();
    expect(loadData().location).toBeNull();
  });

  it('swallows localStorage failures', () => {
    const proto = Object.getPrototypeOf(localStorage) as Storage;
    vi.spyOn(proto, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(proto, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(proto, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(loadData().ballots).toEqual({});
    expect(() => saveData({ location: charlotteLocation })).not.toThrow();
    expect(() => clearAllData()).not.toThrow();
  });
});
