/**
 * The bundled ballot: types, lookups, and dates.
 *
 * The ballot itself is data. Each election and county is one JSON pack under
 * `./ballots/<election-id>/<county>.json`, checked by `validateBallotFile`
 * (see ballotFile.ts) when it loads and in CI. To add a county, add a pack;
 * nothing here changes.
 *
 * Mecklenburg 2026 sources are listed in its pack (`provenance`, and a source
 * on every position and measure). Coverage rule: two sourced positions per
 * candidate when primary sources exist; same topics within a race when
 * candidates addressed them. Candidates with no findable primary-source
 * positions use NO_PUBLIC_POSITIONS_NOTE.
 */

import { COUNTY_MECKLENBURG, inScope, scoped } from './jurisdiction';
import type { BallotScope, Election } from './jurisdiction';
import { LOCALE, t } from '../i18n';
import { assertBallotFile, type BallotFile, type CandidateRecord, type DeadlineRecord, type MeasureRecord } from './ballotFile';

export type { Position, Source } from './ballotFile';

export type Candidate = CandidateRecord & BallotScope;
export type BallotMeasure = MeasureRecord & BallotScope;
export type ElectionDeadline = DeadlineRecord;

/** Every pack in ./ballots, loaded at build time and checked before use. */
const PACK_MODULES = import.meta.glob<{ default: unknown }>('./ballots/*/*.json', { eager: true });

export interface BallotPack {
  file: BallotFile;
  candidates: Candidate[];
  measures: BallotMeasure[];
  group(id: string): Candidate[];
}

function toPack(file: BallotFile): BallotPack {
  const groups = new Map(file.candidateGroups.map((g) => [g.id, scoped<CandidateRecord>(file.scope, g.candidates)]));
  return {
    file,
    candidates: [...groups.values()].flat(),
    measures: scoped<MeasureRecord>(file.scope, file.measures),
    group: (id) => groups.get(id) ?? [],
  };
}

export const BALLOT_PACKS: BallotPack[] = Object.entries(PACK_MODULES)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([path, mod]) => toPack(assertBallotFile(mod.default, path)));

const MECKLENBURG = BALLOT_PACKS.find((p) => p.file.scope.countyId === COUNTY_MECKLENBURG);
if (!MECKLENBURG) throw new Error('The Mecklenburg ballot pack is missing.');

/** The pack for one county in the bundled election, if there is one. */
export function packFor(countyId: string = COUNTY_MECKLENBURG, electionId = ELECTION.id): BallotPack | undefined {
  return BALLOT_PACKS.find((p) => p.file.scope.countyId === countyId && p.file.election.id === electionId);
}

export const ELECTION: Election = MECKLENBURG.file.election;

/** Every bundled race and measure is from this election, compiled for this county pack. */
export const MECKLENBURG_2026: BallotScope = MECKLENBURG.file.scope;

/** Printed ballot for Mecklenburg County, style B0001, posted by the NC State Board of Elections. */
export const MECKLENBURG_SAMPLE_BALLOT = MECKLENBURG.file.sampleBallot!;

// Data provenance - for transparency
export const DATA_PROVENANCE = MECKLENBURG.file.provenance;

/** The dates list for one election: its own deadlines, then Election Day, in date order. */
export function deadlinesFor(election: Election, deadlines: ElectionDeadline[]): ElectionDeadline[] {
  const own = deadlines.filter((d) => d.electionId === election.id);
  const electionDay: ElectionDeadline = {
    electionId: election.id,
    name: 'Election Day',
    date: election.date,
    hours: election.pollHours,
    critical: true,
  };
  return [...own, electionDay].sort((a, b) => a.date.localeCompare(b.date));
}

export const DEADLINES: ElectionDeadline[] = deadlinesFor(ELECTION, MECKLENBURG.file.deadlines);

export const NC_VOTER_SEARCH_URL = 'https://vt.ncsbe.gov/reglkup/';

// Official source URLs for data verification
export const OFFICIAL_SOURCES = {
  ncVoterSearch: 'https://vt.ncsbe.gov/reglkup/',
  ncsbeSite: 'https://www.ncsbe.gov/',
  ncsbeCandidateLists: 'https://www.ncsbe.gov/results-data/candidate-lists',
  ncsbeGeneralList:
    'https://dl.ncsbe.gov/Elections/2026/Candidate%20Filing/2026_general_candidate_list_by_contest_federal_and_state.pdf',
  ncsbeJudicialGuide:
    'https://www.ncsbe.gov/voting/upcoming-election/judicial-voter-guide-2026-general-election',
  meckCandidates: 'https://apps.meckboe.org/Candidates_new.aspx',
  stateReferendums: 'https://s3.amazonaws.com/dl.ncsbe.gov/Elections/2026/Candidate%20Filing/statewide_referendums_20261103.pdf',
  countyReferendums: 'https://s3.amazonaws.com/dl.ncsbe.gov/Elections/2026/Candidate%20Filing/referendums_20261103.pdf',
  meckBoe: 'https://www.mecknc.gov/boe',
  ncVoterId: 'https://www.ncsbe.gov/voting/voter-id',
};

/** Same wording for every candidate with no findable primary-source positions. */
export const NO_PUBLIC_POSITIONS_NOTE = noPublicPositionsNote(DATA_PROVENANCE.lastVerifiedLabel);

export function noPublicPositionsNote(checkedOn: string): string {
  return `No public issue positions from this candidate's official campaign materials or questionnaires were available as of ${checkedOn}.`;
}

export const POSITIONS_PER_CANDIDATE = 2;

// Mecklenburg's groups, by role. Other counties use the same group ids.
export const US_SENATE: Candidate[] = MECKLENBURG.group('us-senate');
export const US_HOUSE_NC12: Candidate[] = MECKLENBURG.group('us-house-nc-12');
export const US_HOUSE_NC14: Candidate[] = MECKLENBURG.group('us-house-nc-14');
export const US_HOUSE_NC8: Candidate[] = MECKLENBURG.group('us-house-nc-8');
export const NC_SUPREME_COURT: Candidate[] = MECKLENBURG.group('state-supreme-court');
export const NC_COURT_OF_APPEALS: Candidate[] = MECKLENBURG.group('state-court-of-appeals');
export const STATE_LEGISLATURE: Candidate[] = MECKLENBURG.group('state-legislature');
export const LOCAL_RACES: Candidate[] = MECKLENBURG.group('local');
export const AMENDMENTS: BallotMeasure[] = MECKLENBURG.measures.filter((m) => m.type === 'amendment');
export const CHARLOTTE_BONDS: BallotMeasure[] = MECKLENBURG.measures.filter((m) => m.type === 'bond');

// === HELPERS ===

/**
 * Filter races to the voter's districts when we know them. Only records from
 * the bundled election and the voter's county pack (Mecklenburg unless named)
 * are returned.
 */
export function getCandidatesForLocation(location: {
  countyId?: string;
  /** U.S. House district, e.g. NC-12. Null when the point matched none. */
  district: string | null;
  ncSenate?: string;
  ncHouse?: string;
  commission?: string;
  superiorCourt?: string;
}): Candidate[] {
  const pack = packFor(location.countyId ?? COUNTY_MECKLENBURG);
  if (!pack) return [];
  const houseGroups = pack.file.candidateGroups.filter((g) => g.id.startsWith('us-house-')).map((g) => pack.group(g.id));
  const all: Candidate[] = [
    ...pack.group('us-senate'),
    ...pack.group('state-supreme-court'),
    ...pack.group('state-court-of-appeals'),
    // Only some Superior Court districts vote in a given year. Without a match we can't say which, if any,
    // is the voter's, so none is shown and notCoveredForLocation says so.
    ...pack.group('state-superior-court').filter((c) => c.district === location.superiorCourt),
    ...pack.group('state-district-court'),
  ];

  if (location.district) {
    const office = `U.S. House ${location.district}`;
    all.push(...houseGroups.flat().filter((c) => c.office === office));
  }

  const senate = location.ncSenate;
  const house = location.ncHouse;
  if (senate || house) {
    for (const c of pack.group('state-legislature')) {
      if (c.office.startsWith('NC Senate') && senate) {
        if (c.district === senate) all.push(c);
      } else if (c.office.startsWith('NC House') && house) {
        if (c.district === house) all.push(c);
      } else if (!c.office.startsWith('NC Senate') && !c.office.startsWith('NC House')) {
        all.push(c);
      }
    }
  } else {
    all.push(...pack.group('state-legislature'));
  }

  for (const c of pack.group('local')) {
    if (c.office.includes('Commission District') && location.commission) {
      if (c.district === location.commission) all.push(c);
    } else {
      all.push(c);
    }
  }

  return inScope(all, { electionId: ELECTION.id, countyId: location.countyId ?? COUNTY_MECKLENBURG });
}

/** U.S. House districts that have a race in the bundled data, e.g. NC-12. */
export function houseDistrictsOnBallot(): Set<string> {
  const prefix = 'U.S. House ';
  return new Set(allCandidates().filter((c) => c.office.startsWith(prefix)).map((c) => c.office.slice(prefix.length)));
}

/** Every bundled measure, statewide and local. */
export const ALL_MEASURES: BallotMeasure[] = BALLOT_PACKS.flatMap((p) => p.measures);

/**
 * The measures on one voter's ballot, from the bundled election and their
 * county pack: statewide questions first, then county and city ones. A city
 * measure shows only when the voter is inside that city.
 */
export function measuresForLocation(location: {
  countyId?: string;
  municipalityId?: string | null;
}): { statewide: BallotMeasure[]; local: BallotMeasure[] } {
  const countyId = location.countyId ?? COUNTY_MECKLENBURG;
  const mine = inScope(ALL_MEASURES, { electionId: ELECTION.id, countyId });
  const local = new Set([countyId, location.municipalityId].filter(Boolean));
  return {
    statewide: mine.filter((m) => m.jurisdictionId === m.stateId),
    local: mine.filter((m) => local.has(m.jurisdictionId)),
  };
}

export interface MissingContest {
  office: string;
  seats: number;
  /** True when only some voters have it and we cannot tell if this one does. */
  someAreas: boolean;
}

/**
 * Contests on this voter's official ballot that the ballot screen does not show: VOTR does not
 * have them yet, or cannot tell whether this voter has them.
 * `atLeast` counts only the ones we know are on it.
 */
export function notCoveredForLocation(location: {
  countyId?: string;
  ncHouse?: string;
  commission?: string;
  superiorCourt?: string;
}): { contests: MissingContest[]; atLeast: number } {
  const contests: MissingContest[] = [];
  const unknown = { ncHouse: 'NC House', commission: 'Mecklenburg County Commission' };
  const listed = new Set<string>();
  for (const n of packFor(location.countyId)?.file.notCovered ?? []) {
    if (n.district) {
      const mine = location[n.district.field];
      if (!mine) {
        const office = unknown[n.district.field];
        if (!listed.has(office)) contests.push({ office, seats: 1, someAreas: true });
        listed.add(office);
        continue;
      }
      if (mine !== n.district.id) continue;
    }
    contests.push({ office: n.office, seats: n.seats, someAreas: !!n.someAreas });
  }
  // A race VOTR has, in a district the lookup could not match.
  const pack = packFor(location.countyId);
  if (pack?.group('state-superior-court').length && !location.superiorCourt) {
    contests.push({ office: 'NC Superior Court Judge', seats: 1, someAreas: true });
  }
  return { contests, atLeast: contests.reduce((sum, c) => sum + (c.someAreas ? 0 : c.seats), 0) };
}

const NAME_SUFFIXES = new Set(['JR', 'SR', 'II', 'III', 'IV', 'V']);

/** Surname for neutral A–Z order. Ignores Jr., Sr., and roman-numeral suffixes. */
export function lastNameKey(name: string): string {
  const tokens = name
    .replace(/,/g, ' ')
    .split(/\s+/)
    .map((token) => token.replace(/\./g, ''))
    .filter(Boolean);
  while (tokens.length > 1 && NAME_SUFFIXES.has(tokens[tokens.length - 1].toUpperCase())) {
    tokens.pop();
  }
  return tokens[tokens.length - 1] || name;
}

/**
 * Sort candidates alphabetically by last name.
 * Used to ensure neutral display order (no party advantage).
 */
export function sortCandidatesAlphabetically(candidates: Candidate[]): Candidate[] {
  return [...candidates].sort((a, b) => {
    const byLast = lastNameKey(a.name).localeCompare(lastNameKey(b.name), 'en');
    if (byLast !== 0) return byLast;
    return a.name.localeCompare(b.name, 'en');
  });
}

function localDay(dateString: string): Date {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Whole calendar days from today to dateString in the viewer's local timezone.
 * Uses the year/month/day numbers, not elapsed milliseconds, so the November
 * daylight-saving fallback in US Eastern time does not add a phantom day.
 */
export function getDaysUntil(dateString: string, now = new Date()): number {
  const target = localDay(dateString);
  const utcToday = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const utcTarget = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate());
  return Math.round((utcTarget - utcToday) / 86_400_000);
}

/** Deadline banner: "Passed", "Last day", "1 day left", "12 days left". */
export function formatDaysLeft(days: number): string {
  if (days < 0) return t('passed');
  if (days === 0) return t('lastDay');
  if (days === 1) return t('oneDayLeft');
  return t('daysLeft', { n: days });
}

/** Dates list: "Passed", "Today", "1 day", "12 days". */
export function formatDaysShort(days: number): string {
  if (days < 0) return t('passed');
  if (days === 0) return t('today');
  if (days === 1) return t('oneDay');
  return t('nDays', { n: days });
}

/** Shown once Election Day is in the past. Factual; no results and no advice. */
export function electionPassedNote(now = new Date()): string | null {
  if (getDaysUntil(ELECTION.date, now) >= 0) return null;
  return t('electionPassed', { date: formatDate(ELECTION.date) });
}

export function formatDate(dateString: string): string {
  return localDay(dateString).toLocaleDateString(LOCALE, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(dateString: string): string {
  return localDay(dateString).toLocaleDateString(LOCALE, { month: 'short', day: 'numeric' });
}

/** Month and day as separate pieces, in the voter's language: { month: 'Oct', day: '9' }. */
export function dateParts(dateString: string): { month: string; day: string } {
  const d = localDay(dateString);
  return {
    month: d.toLocaleDateString(LOCALE, { month: 'short' }).replace('.', ''),
    day: String(d.getDate()),
  };
}

export function formatMoney(amount: number): string {
  if (amount >= 1_000_000_000) return `$${(amount / 1_000_000_000).toFixed(1)}B`;
  if (amount >= 1_000_000) return `$${Math.round(amount / 1_000_000)}M`;
  if (amount >= 1_000) return `$${Math.round(amount / 1_000)}K`;
  return `$${amount}`;
}

export function allCandidates(): Candidate[] {
  return BALLOT_PACKS.flatMap((p) => p.candidates);
}

/** Unique office titles on the bundled 2026 ballot. */
export function allBallotOffices(): string[] {
  return [...new Set(allCandidates().map((c) => c.office))].sort();
}

export function allMeasureIds(): string[] {
  return ALL_MEASURES.map((m) => m.id);
}

export function getNextCriticalDeadline(): ElectionDeadline | null {
  for (const d of DEADLINES) {
    if (d.critical && getDaysUntil(d.date) >= 0) {
      return d;
    }
  }
  return null;
}
