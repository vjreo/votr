/**
 * Share a voting plan as a link, with no server.
 *
 * The plan rides in the URL fragment (#plan=...). Browsers never send the
 * fragment to a server, so the picks reach only the person who opens the link.
 * The street address and ZIP are left out on purpose: the link carries the
 * districts that decide the ballot, not where the voter lives.
 */
import { ELECTION } from '../data/ballot';
import {
  sanitizeCandidatePicks,
  sanitizeLocation,
  sanitizeMeasurePicks,
  type BallotPicks,
  type UserLocation,
} from './storage';

const PREFIX = '#plan=';
const VERSION = 1;

export interface SharedPlan {
  electionId: string;
  location: UserLocation;
  picks: BallotPicks;
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): string {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** The part of a location that is safe to put in a link: districts, not the street. */
export function shareableLocation(loc: UserLocation): UserLocation {
  const { address: _address, zip: _zip, lookupSource: _source, ...rest } = loc;
  return { ...rest, address: loc.place ?? 'Shared plan' };
}

export function encodePlan(location: UserLocation, picks: BallotPicks, electionId = ELECTION.id): string {
  const payload = {
    v: VERSION,
    e: electionId,
    l: shareableLocation(location),
    c: picks.candidatePicks.map((p) => [p.candidateId, p.leaning]),
    m: picks.measurePicks.map((p) => [p.measureId, p.leaning]),
  };
  return PREFIX + toBase64Url(JSON.stringify(payload));
}

/** Read a plan from a URL hash. Anything malformed, or for another election, is ignored. */
export function decodePlan(hash: string, electionId = ELECTION.id, now = Date.now()): SharedPlan | null {
  if (!hash.startsWith(PREFIX) || hash.length > 8000) return null;
  try {
    const raw = JSON.parse(fromBase64Url(hash.slice(PREFIX.length))) as Record<string, unknown>;
    if (raw.v !== VERSION || raw.e !== electionId) return null;
    const location = sanitizeLocation(raw.l);
    if (!location) return null;
    const rows = (v: unknown) => (Array.isArray(v) ? v.filter((r) => Array.isArray(r) && r.length === 2) : []);
    const candidatePicks = sanitizeCandidatePicks(
      rows(raw.c).map(([candidateId, leaning]) => ({ candidateId, leaning, timestamp: now })),
    );
    const measurePicks = sanitizeMeasurePicks(
      rows(raw.m).map(([measureId, leaning]) => ({ measureId, leaning, timestamp: now })),
    );
    return { electionId, location, picks: { candidatePicks, measurePicks } };
  } catch {
    return null;
  }
}

export function planLink(location: UserLocation, picks: BallotPicks, base: string): string {
  return base.split('#')[0] + encodePlan(location, picks);
}
