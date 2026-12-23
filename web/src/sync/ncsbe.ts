/**
 * Compare a ballot pack with the NC State Board of Elections candidate list.
 *
 * NCSBE publishes one CSV per year (Candidate_Listing_<year>.csv) on its
 * public download bucket. That file also holds candidates' mailing
 * addresses, phones and emails. This module reads only the election date,
 * county, contest, name on ballot and party, and nothing else leaves it.
 *
 * The result is a list of differences for a person to review. Candidate
 * records need sourced positions, which a script cannot write, so the sync
 * reports rather than edits.
 */
import type { BallotFile } from '../data/ballotFile';

export const NCSBE_BUCKET = 'https://s3.amazonaws.com/dl.ncsbe.gov';

export function candidateListUrl(year: string): string {
  return `${NCSBE_BUCKET}/Elections/${year}/Candidate%20Filing/Candidate_Listing_${year}.csv`;
}

export interface OfficialCandidate {
  contest: string;
  office: string | null;
  name: string;
  party: string;
}

/** Minimal RFC 4180 CSV parser: quoted fields, doubled quotes, CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c !== ''));
}

const PARTIES: Record<string, string> = {
  DEM: 'Democratic',
  REP: 'Republican',
  LIB: 'Libertarian',
  GRE: 'Green',
  UNA: 'Unaffiliated',
  CST: 'Constitution',
  JFA: 'Justice For All',
  NLB: 'No Labels',
  WTP: 'We The People',
};

export function partyName(code: string): string {
  return PARTIES[code.trim().toUpperCase()] ?? (code.trim() || 'Nonpartisan');
}

const titleCase = (s: string) =>
  s
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\bNc\b/g, 'NC')
    .replace(/\b(\d+)([a-z])\b/g, (_, d: string, l: string) => d + l.toUpperCase())
    .replace(/\b(Of|And|The)\b/g, (w) => w.toLowerCase());
const n = (digits: string) => String(Number(digits));

/** Map an NCSBE contest name to the office string VOTR uses, or null when VOTR has no rule for it. */
export function officeFor(contest: string, countyName: string): string | null {
  const c = contest.trim().toUpperCase();
  const county = titleCase(countyName);
  let m: RegExpMatchArray | null;
  if (c === 'US SENATE') return 'U.S. Senate';
  if ((m = c.match(/^US HOUSE OF REPRESENTATIVES DISTRICT (\d+)$/))) return `U.S. House NC-${n(m[1])}`;
  if ((m = c.match(/^NC SUPREME COURT (?:ASSOCIATE JUSTICE|CHIEF JUSTICE) SEAT (\d+)$/))) return `NC Supreme Court Seat ${m[1].padStart(2, '0')}`;
  if ((m = c.match(/^NC COURT OF APPEALS JUDGE SEAT (\d+)$/))) return `NC Court of Appeals Seat ${m[1].padStart(2, '0')}`;
  if ((m = c.match(/^NC STATE SENATE DISTRICT (\d+)$/))) return `NC Senate District ${n(m[1])}`;
  if ((m = c.match(/^NC HOUSE OF REPRESENTATIVES DISTRICT (\d+)$/))) return `NC House District ${n(m[1])}`;
  if ((m = c.match(/^(?:NC )?DISTRICT ATTORNEY DISTRICT (\d+)$/))) return `District Attorney (District ${n(m[1])})`;
  if ((m = c.match(/^NC (SUPERIOR|DISTRICT) COURT JUDGE DISTRICT (\w+) SEAT (\d+)( \(UNEXPIRED\))?$/))) {
    return `NC ${titleCase(m[1])} Court Judge District ${m[2]} Seat ${m[3].padStart(2, '0')}${m[4] ? ' (Unexpired)' : ''}`;
  }
  if (c === `${countyName.trim().toUpperCase()} SOIL AND WATER CONSERVATION DISTRICT SUPERVISOR`) {
    return `${county} Soil and Water Conservation District Supervisor`;
  }
  const prefix = `${countyName.trim().toUpperCase()} COUNTY `;
  if (c.startsWith(prefix)) {
    const rest = c.slice(prefix.length);
    if (rest === 'BOARD OF COMMISSIONERS AT-LARGE') return `${county} Commissioners At-Large`;
    if ((m = rest.match(/^BOARD OF COMMISSIONERS DISTRICT (\d+)$/))) return `${county} Commission District ${n(m[1])}`;
    if (rest === 'CLERK OF SUPERIOR COURT') return `${county} Clerk of Superior Court`;
    if (rest === 'SHERIFF') return `${county} Sheriff`;
  }
  return null;
}

/** The general-election rows for one county, with only the fields VOTR uses. */
export function officialCandidates(csv: string, countyName: string, electionDate: string): OfficialCandidate[] {
  const [header, ...rows] = parseCsv(csv);
  if (!header) return [];
  const col = (name: string) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`NCSBE file has no "${name}" column. The format may have changed.`);
    return i;
  };
  const [iDate, iCounty, iContest, iName, iParty] = ['election_dt', 'county_name', 'contest_name', 'name_on_ballot', 'party_candidate'].map(col);
  const [y, mo, d] = electionDate.split('-');
  const date = `${mo}/${d}/${y}`;
  const want = countyName.trim().toUpperCase();
  return rows
    .filter((r) => r[iDate] === date && r[iCounty]?.toUpperCase() === want)
    .map((r) => ({
      contest: r[iContest],
      office: officeFor(r[iContest], countyName),
      name: r[iName].trim(),
      party: partyName(r[iParty]),
    }));
}

const key = (office: string, name: string) => `${office}|${name.toLowerCase().replace(/[^a-z0-9]/g, '')}`;

export interface SyncReport {
  missing: OfficialCandidate[];
  notOnList: { office: string; name: string; party: string }[];
  partyChanged: { office: string; name: string; ours: string; official: string }[];
  contestsNotCovered: { contest: string; candidates: string[] }[];
}

export function compare(pack: BallotFile, official: OfficialCandidate[]): SyncReport {
  const ours = pack.candidateGroups.flatMap((g) => g.candidates);
  const ourOffices = new Set(ours.map((c) => c.office));
  const ourByKey = new Map(ours.map((c) => [key(c.office, c.name), c]));
  const officialByKey = new Map(official.filter((o) => o.office).map((o) => [key(o.office!, o.name), o]));

  const missing = official.filter((o) => o.office && ourOffices.has(o.office) && !ourByKey.has(key(o.office, o.name)));
  const coveredOffices = new Set(official.map((o) => o.office).filter(Boolean));
  const notOnList = ours
    .filter((c) => coveredOffices.has(c.office) && !officialByKey.has(key(c.office, c.name)))
    .map((c) => ({ office: c.office, name: c.name, party: c.party }));
  const partyChanged = [...ourByKey.entries()].flatMap(([k, c]) => {
    const o = officialByKey.get(k);
    return o && o.party !== c.party ? [{ office: c.office, name: c.name, ours: c.party, official: o.party }] : [];
  });
  const uncovered = new Map<string, string[]>();
  for (const o of official) {
    if (o.office && ourOffices.has(o.office)) continue;
    uncovered.set(o.contest, [...(uncovered.get(o.contest) ?? []), o.name]);
  }
  return {
    missing,
    notOnList,
    partyChanged,
    contestsNotCovered: [...uncovered.entries()].map(([contest, candidates]) => ({ contest, candidates })).sort((a, b) => a.contest.localeCompare(b.contest)),
  };
}

export function hasDifferences(r: SyncReport): boolean {
  return r.missing.length + r.notOnList.length + r.partyChanged.length + r.contestsNotCovered.length > 0;
}

export function reportMarkdown(r: SyncReport, packPath: string, sourceUrl: string, checkedOn: string): string {
  const out = [
    `Checked \`${packPath}\` against the [NC State Board of Elections candidate list](${sourceUrl}) on ${checkedOn}.`,
    '',
  ];
  if (!hasDifferences(r)) return [...out, 'No differences.'].join('\n');
  const section = (title: string, lines: string[]) => {
    if (lines.length) out.push(`### ${title}`, '', ...lines, '');
  };
  section('On the official list, missing from VOTR', r.missing.map((o) => `- ${o.office}: ${o.name} (${o.party})`));
  section('In VOTR, not on the official list', r.notOnList.map((c) => `- ${c.office}: ${c.name} (${c.party})`));
  section('Party differs', r.partyChanged.map((c) => `- ${c.office}: ${c.name}, VOTR says ${c.ours}, NCSBE says ${c.official}`));
  section(
    'Contests on the official list that VOTR does not show',
    r.contestsNotCovered.map((c) => `- ${titleCase(c.contest)}: ${c.candidates.join(', ')}`),
  );
  out.push('Each candidate VOTR adds still needs sourced positions (see docs/BALLOT_DATA.md). This report only lists what changed.');
  return out.join('\n');
}
