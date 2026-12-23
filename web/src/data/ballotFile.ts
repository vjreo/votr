/**
 * Ballot packs are data, not code.
 *
 * One JSON file per election and county, at
 * `web/src/data/ballots/<election-id>/<county>.json`. A new county is a new
 * file in the same shape; the screens do not change. `validateBallotFile`
 * is the contract: the test suite runs it on every pack, so a pack with a
 * missing source, an http link, or a one-sided measure fails CI.
 */
import { isOcdId, type BallotScope, type Election, type ElectionType } from './jurisdiction';

export interface Position {
  issueName: string;
  issueId: string;
  stance: string;
  source: string;
}

export interface Source {
  url: string;
  source_type: string;
  title: string;
}

export interface CandidateRecord {
  id: string;
  name: string;
  party: string;
  office: string;
  officeLevel: 'federal' | 'state' | 'state_legislature' | 'local';
  district: string | null;
  bio?: string;
  positions: Position[];
  sources: Source[];
  dataStatus: 'complete' | 'incomplete';
  dataStatusNote?: string;
  unopposed?: boolean;
  /** YYYY-MM-DD. When this record's sources were checked, if not on the pack's `lastVerified` date. */
  lastChecked?: string;
}

export interface MeasureRecord {
  id: string;
  type: 'amendment' | 'bond';
  title: string;
  shortTitle: string;
  ballotQuestion: string;
  explanation?: string;
  principal?: number;
  estimatedTaxImpact?: string;
  choices: string[];
  city?: string;
  /** Who puts the measure on the ballot: the state for an amendment, the city for its bonds. */
  jurisdictionId: string;
  sources: Source[];
}

/** A contest that is on voters' ballots but not in this pack yet. The ballot says so. */
export interface NotCoveredRecord {
  office: string;
  /** Contests under this heading, e.g. 10 judge seats. */
  seats: number;
  /** Contest names as the state board prints them. */
  contests: string[];
  /** Only voters in this district have it. */
  district?: { field: 'ncHouse' | 'commission'; id: string };
  /** Only some areas have it, and the lookup cannot tell which. */
  someAreas?: boolean;
}

export interface DeadlineRecord {
  electionId: string;
  name: string;
  date: string;
  hours?: string;
  critical: boolean;
}

/**
 * Candidate groups by role. The ids are the same in every county so the
 * lookup can filter by district: `us-house-<state>-<n>` per House district.
 */
export const GROUP_ID = /^(us-senate|state-supreme-court|state-court-of-appeals|state-superior-court|state-district-court|us-house-[a-z]{2}-\d{1,2}|state-legislature|local)$/;

export interface BallotFile {
  $comment?: string;
  formatVersion: 1;
  election: Election;
  scope: BallotScope;
  sampleBallot?: { title: string; url: string };
  provenance: { lastVerified: string; lastVerifiedLabel: string; sources: string[] };
  /** Deadlines before Election Day. Election Day comes from `election`. */
  deadlines: DeadlineRecord[];
  candidateGroups: { id: string; candidates: CandidateRecord[] }[];
  measures: MeasureRecord[];
  notCovered?: NotCoveredRecord[];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ELECTION_TYPES: ElectionType[] = ['general', 'primary', 'runoff', 'special', 'municipal'];
const OFFICE_LEVELS = ['federal', 'state', 'state_legislature', 'local'];

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const https = (v: unknown): boolean => {
  if (!str(v)) return false;
  try {
    return new URL(v).protocol === 'https:';
  } catch {
    return false;
  }
};

/** Every problem with a ballot pack, as readable lines. Empty means it is valid. */
export function validateBallotFile(raw: unknown): string[] {
  const errors: string[] = [];
  const fail = (where: string, what: string) => errors.push(`${where}: ${what}`);
  if (!isObj(raw)) return ['file: not a JSON object'];

  if (raw.formatVersion !== 1) fail('formatVersion', 'must be 1');

  const e = raw.election;
  if (!isObj(e)) fail('election', 'missing');
  else {
    if (!str(e.id)) fail('election.id', 'missing');
    if (!str(e.name)) fail('election.name', 'missing');
    if (!str(e.date) || !DATE.test(e.date)) fail('election.date', 'must be YYYY-MM-DD');
    if (!ELECTION_TYPES.includes(e.type as ElectionType)) fail('election.type', `must be one of ${ELECTION_TYPES.join(', ')}`);
    if (!str(e.jurisdictionId) || !isOcdId(e.jurisdictionId)) fail('election.jurisdictionId', 'must be an OCD id');
  }

  const s = raw.scope;
  if (!isObj(s)) fail('scope', 'missing');
  else {
    if (isObj(e) && s.electionId !== e.id) fail('scope.electionId', 'must match election.id');
    for (const k of ['stateId', 'countyId'] as const) {
      if (!str(s[k]) || !isOcdId(s[k] as string)) fail(`scope.${k}`, 'must be an OCD id');
    }
    if (str(s.stateId) && str(s.countyId) && !(s.countyId as string).startsWith(`${s.stateId}/county:`)) {
      fail('scope.countyId', 'must be a county inside scope.stateId');
    }
  }

  if (raw.sampleBallot !== undefined) {
    const sb = raw.sampleBallot;
    if (!isObj(sb) || !str(sb.title) || !https(sb.url)) fail('sampleBallot', 'needs a title and an https url');
  }

  const p = raw.provenance;
  if (!isObj(p) || !str(p.lastVerified) || !DATE.test(p.lastVerified as string) || !str(p.lastVerifiedLabel) || !Array.isArray(p.sources) || p.sources.length === 0) {
    fail('provenance', 'needs lastVerified (YYYY-MM-DD), lastVerifiedLabel, and at least one source');
  }

  if (!Array.isArray(raw.deadlines)) fail('deadlines', 'must be a list');
  else
    raw.deadlines.forEach((d, i) => {
      const at = `deadlines[${i}]`;
      if (!isObj(d)) return fail(at, 'not an object');
      if (isObj(e) && d.electionId !== e.id) fail(at, 'electionId must match election.id');
      if (!str(d.name)) fail(at, 'missing name');
      if (d.name === 'Election Day') fail(at, 'Election Day comes from the election record; do not list it');
      if (!str(d.date) || !DATE.test(d.date)) fail(at, 'date must be YYYY-MM-DD');
      if (typeof d.critical !== 'boolean') fail(at, 'critical must be true or false');
    });

  const ids = new Set<string>();
  const unique = (id: unknown, at: string) => {
    if (!str(id)) return fail(at, 'missing id');
    if (ids.has(id)) fail(at, `duplicate id ${id}`);
    ids.add(id);
  };
  const sources = (list: unknown, at: string) => {
    if (!Array.isArray(list)) return fail(at, 'sources must be a list');
    list.forEach((src, j) => {
      if (!isObj(src) || !https(src.url) || !str(src.title) || !str(src.source_type)) {
        fail(`${at}.sources[${j}]`, 'needs an https url, a title, and a source_type');
      }
    });
  };

  if (!Array.isArray(raw.candidateGroups)) fail('candidateGroups', 'must be a list');
  else {
    const groupIds = new Set<string>();
    raw.candidateGroups.forEach((g, gi) => {
      const gat = `candidateGroups[${gi}]`;
      if (!isObj(g) || !str(g.id) || !GROUP_ID.test(g.id)) return fail(gat, `id must match ${GROUP_ID}`);
      if (groupIds.has(g.id)) fail(gat, `duplicate group ${g.id}`);
      groupIds.add(g.id);
      if (!Array.isArray(g.candidates)) return fail(gat, 'candidates must be a list');
      g.candidates.forEach((c, ci) => {
        const at = `${g.id}[${ci}]`;
        if (!isObj(c)) return fail(at, 'not an object');
        unique(c.id, at);
        for (const k of ['name', 'party', 'office'] as const) if (!str(c[k])) fail(at, `missing ${k}`);
        if (!OFFICE_LEVELS.includes(c.officeLevel as string)) fail(at, `officeLevel must be one of ${OFFICE_LEVELS.join(', ')}`);
        if (!(c.district === null || str(c.district))) fail(at, 'district must be a string or null');
        if (c.dataStatus !== 'complete' && c.dataStatus !== 'incomplete') fail(at, 'dataStatus must be complete or incomplete');
        if (c.lastChecked !== undefined && (!str(c.lastChecked) || !DATE.test(c.lastChecked))) fail(at, 'lastChecked must be YYYY-MM-DD');
        if (!Array.isArray(c.positions)) fail(at, 'positions must be a list');
        else
          c.positions.forEach((pos, pi) => {
            if (!isObj(pos) || !str(pos.issueName) || !str(pos.issueId) || !str(pos.stance) || !https(pos.source)) {
              fail(`${at}.positions[${pi}]`, 'needs issueName, issueId, stance, and an https source');
            }
          });
        sources(c.sources, at);
      });
    });
  }

  if (!Array.isArray(raw.measures)) fail('measures', 'must be a list');
  else
    raw.measures.forEach((m, mi) => {
      const at = `measures[${mi}]`;
      if (!isObj(m)) return fail(at, 'not an object');
      unique(m.id, at);
      if (m.type !== 'amendment' && m.type !== 'bond') fail(at, 'type must be amendment or bond');
      for (const k of ['title', 'shortTitle', 'ballotQuestion'] as const) if (!str(m[k])) fail(at, `missing ${k}`);
      if (!Array.isArray(m.choices) || m.choices.length < 2) fail(at, 'needs at least two choices');
      if (!str(m.jurisdictionId) || !isOcdId(m.jurisdictionId)) fail(at, 'jurisdictionId must be an OCD id');
      if (m.principal !== undefined && (typeof m.principal !== 'number' || m.principal <= 0)) fail(at, 'principal must be a positive number');
      sources(m.sources, at);
      if (Array.isArray(m.sources) && m.sources.length === 0) fail(at, 'needs at least one source');
    });

  if (raw.notCovered !== undefined) {
    if (!Array.isArray(raw.notCovered)) fail('notCovered', 'must be a list');
    else
      raw.notCovered.forEach((n, i) => {
        const at = `notCovered[${i}]`;
        if (!isObj(n)) return fail(at, 'not an object');
        if (!str(n.office)) fail(at, 'missing office');
        if (!Number.isInteger(n.seats) || (n.seats as number) < 1) fail(at, 'seats must be a whole number of at least 1');
        if (!Array.isArray(n.contests) || n.contests.length === 0 || !n.contests.every(str)) fail(at, 'needs the board contest names');
        if (n.district !== undefined && (!isObj(n.district) || !['ncHouse', 'commission'].includes(n.district.field as string) || !str(n.district.id))) {
          fail(at, 'district needs a field (ncHouse or commission) and an id');
        }
      });
  }

  return errors;
}

/** Validate, or throw with every problem listed. */
export function assertBallotFile(raw: unknown, name = 'ballot pack'): BallotFile {
  const errors = validateBallotFile(raw);
  if (errors.length) throw new Error(`${name} is invalid:\n- ${errors.join('\n- ')}`);
  return raw as BallotFile;
}
