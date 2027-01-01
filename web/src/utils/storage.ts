/**
 * Local storage utilities for VOTR
 * 
 * All user data stays on device. Nothing is sent to any server.
 * Each device is independent — friends can share the link and 
 * each person's picks are private to their own device.
 */

import { isIssueId } from '../data/issues';
import { isStopId, type Visit } from '../data/stops';
import { ELECTION } from '../data/ballot';
import { COUNTY_MECKLENBURG, PLACE_CHARLOTTE, isOcdId } from '../data/jurisdiction';

const STORAGE_KEY = 'votr_data';

export interface UserLocation {
  address: string;
  /** OCD id of the county whose ballot pack this address uses. */
  countyId: string;
  /** OCD id of the city or town, when the voter is inside one that has its own ballot items. */
  municipalityId: string | null;
  /** U.S. House district, e.g. NC-12. Null when the point matched none. */
  district: string | null;
  ncSenate?: string;
  ncHouse?: string;
  commission?: string;
  /** Superior Court district, e.g. 26C. Missing on locations saved before December 23, 2026. */
  superiorCourt?: string;
  /** City or town label, e.g. Charlotte, Huntersville, Unincorporated Mecklenburg. */
  place?: string;
  zip?: string;
  lookupSource?: 'geolocation' | 'address' | 'manual';
}

export interface CandidatePick {
  candidateId: string;
  leaning: 'considering' | 'likely' | 'unlikely';
  timestamp: number;
}

export interface MeasurePick {
  measureId: string;
  leaning: 'for' | 'against' | 'undecided';
  timestamp: number;
}

/** Picks for one ballot: one election in one county. */
export interface BallotPicks {
  candidatePicks: CandidatePick[];
  measurePicks: MeasurePick[];
}

/** Stop id to how the voter left it. */
export type Visits = Record<string, Visit>;

export interface StoredData {
  location: UserLocation | null;
  /**
   * Picks kept per ballot, keyed by ballotKey(). Moving to another county or
   * a new election starts a clean ballot; coming back restores the old picks.
   */
  ballots: Record<string, BallotPicks>;
  /** Map stops the voter finished, per ballot like the picks. */
  visits: Record<string, Visits>;
  /** Issue ids the voter kept. Null until they go through the issue cards; [] if they skipped. */
  issues: string[] | null;
  lastUpdated: number;
}

const DEFAULT_DATA: StoredData = {
  location: null,
  ballots: {},
  visits: {},
  issues: null,
  lastUpdated: Date.now(),
};

export const NO_PICKS: BallotPicks = { candidatePicks: [], measurePicks: [] };

/** Which ballot a location's picks belong to: the bundled election in that county. */
export function ballotKey(location: Pick<UserLocation, 'countyId'>, electionId = ELECTION.id): string {
  return `${electionId}|${location.countyId}`;
}

export function picksFor(ballots: Record<string, BallotPicks>, location: UserLocation | null): BallotPicks {
  if (!location) return NO_PICKS;
  return ballots[ballotKey(location)] ?? NO_PICKS;
}

/** Saved data from before picks were kept per ballot was all Mecklenburg, November 3, 2026. */
const LEGACY_BALLOT_KEY = `nc-general-2026|${COUNTY_MECKLENBURG}`;

const US_HOUSE_DISTRICT = /^[A-Z]{2}-\d{1,2}$/;
const CANDIDATE_LEANINGS = new Set(['considering', 'likely', 'unlikely']);
const MEASURE_LEANINGS = new Set(['for', 'against', 'undecided']);
const LOOKUP_SOURCES = new Set(['geolocation', 'address', 'manual']);

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

/** Drop a saved location that cannot drive a ballot. A bad district used to fall through to NC-14. */
export function sanitizeLocation(value: unknown): UserLocation | null {
  if (!value || typeof value !== 'object') return null;
  const loc = value as Record<string, unknown>;
  if (typeof loc.address !== 'string' || !loc.address.trim()) return null;
  const district: UserLocation['district'] | undefined =
    loc.district === null
      ? null
      : typeof loc.district === 'string' && US_HOUSE_DISTRICT.test(loc.district)
        ? loc.district
        : undefined;
  if (district === undefined) return null;

  // Before counties were stored, every location was Mecklenburg and Charlotte was a yes/no.
  const countyId =
    loc.countyId === undefined ? COUNTY_MECKLENBURG : typeof loc.countyId === 'string' && isOcdId(loc.countyId) ? loc.countyId : null;
  if (!countyId) return null;
  let municipalityId: string | null;
  if (loc.municipalityId === null) municipalityId = null;
  else if (typeof loc.municipalityId === 'string' && isOcdId(loc.municipalityId)) municipalityId = loc.municipalityId;
  else if (loc.municipalityId === undefined && typeof loc.isCharlotte === 'boolean') {
    municipalityId = loc.isCharlotte ? PLACE_CHARLOTTE : null;
  } else return null;

  const next: UserLocation = {
    address: loc.address,
    countyId,
    municipalityId,
    district,
  };
  const ncSenate = optionalString(loc.ncSenate);
  const ncHouse = optionalString(loc.ncHouse);
  const commission = optionalString(loc.commission);
  const superiorCourt = optionalString(loc.superiorCourt);
  const place = optionalString(loc.place);
  const zip = optionalString(loc.zip);
  if (ncSenate) next.ncSenate = ncSenate;
  if (ncHouse) next.ncHouse = ncHouse;
  if (commission) next.commission = commission;
  if (superiorCourt) next.superiorCourt = superiorCourt;
  if (place) next.place = place;
  if (zip) next.zip = zip;
  if (typeof loc.lookupSource === 'string' && LOOKUP_SOURCES.has(loc.lookupSource)) {
    next.lookupSource = loc.lookupSource as UserLocation['lookupSource'];
  }
  return next;
}

export function sanitizeCandidatePicks(value: unknown): CandidatePick[] {
  if (!Array.isArray(value)) return [];
  return value.filter((pick): pick is CandidatePick => {
    if (!pick || typeof pick !== 'object') return false;
    const row = pick as CandidatePick;
    return typeof row.candidateId === 'string' && CANDIDATE_LEANINGS.has(row.leaning) && typeof row.timestamp === 'number';
  });
}

export function sanitizeMeasurePicks(value: unknown): MeasurePick[] {
  if (!Array.isArray(value)) return [];
  return value.filter((pick): pick is MeasurePick => {
    if (!pick || typeof pick !== 'object') return false;
    const row = pick as MeasurePick;
    return typeof row.measureId === 'string' && MEASURE_LEANINGS.has(row.leaning) && typeof row.timestamp === 'number';
  });
}

export function sanitizeIssues(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return Array.from(new Set(value.filter(isIssueId)));
}

function sanitizeBallots(value: unknown): Record<string, BallotPicks> {
  const ballots: Record<string, BallotPicks> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ballots;
  for (const [key, row] of Object.entries(value as Record<string, unknown>)) {
    if (!row || typeof row !== 'object') continue;
    const picks = row as Record<string, unknown>;
    const candidatePicks = sanitizeCandidatePicks(picks.candidatePicks);
    const measurePicks = sanitizeMeasurePicks(picks.measurePicks);
    if (candidatePicks.length || measurePicks.length) ballots[key] = { candidatePicks, measurePicks };
  }
  return ballots;
}

function sanitizeVisits(value: unknown): Record<string, Visits> {
  const all: Record<string, Visits> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return all;
  for (const [key, row] of Object.entries(value as Record<string, unknown>)) {
    if (!row || typeof row !== 'object') continue;
    const kept = Object.entries(row).filter(([id, v]) => isStopId(id) && (v === 'done' || v === 'flagged'));
    if (kept.length) all[key] = Object.fromEntries(kept) as Visits;
  }
  return all;
}

export function loadData(): StoredData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DATA, lastUpdated: Date.now() };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const ballots = sanitizeBallots(parsed.ballots);
    // Older saves kept one flat list of picks. They were all for Mecklenburg's 2026 ballot.
    if (parsed.ballots === undefined) {
      const legacy = sanitizeBallots({
        [LEGACY_BALLOT_KEY]: { candidatePicks: parsed.candidatePicks, measurePicks: parsed.measurePicks },
      });
      Object.assign(ballots, legacy);
    }
    return {
      location: sanitizeLocation(parsed.location),
      ballots,
      visits: sanitizeVisits(parsed.visits),
      issues: sanitizeIssues(parsed.issues),
      lastUpdated: typeof parsed.lastUpdated === 'number' ? parsed.lastUpdated : Date.now(),
    };
  } catch {
    return { ...DEFAULT_DATA, lastUpdated: Date.now() };
  }
}

export function saveData(data: Partial<StoredData>): void {
  try {
    const current = loadData();
    const updated = { 
      ...current, 
      ...data, 
      lastUpdated: Date.now() 
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // localStorage unavailable (private browsing, etc.) — silently fail
  }
}

export function clearAllData(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // silently fail
  }
}

