import { describe, expect, it } from 'vitest';
import { compare, hasDifferences, officeFor, officialCandidates, parseCsv, partyName, reportMarkdown } from './ncsbe';
import type { BallotFile } from '../data/ballotFile';

const HEADER =
  '"election_dt","county_name","contest_name","name_on_ballot","first_name","street_address","phone","email","party_candidate"';
const row = (date: string, county: string, contest: string, name: string, party: string) =>
  `"${date}","${county}","${contest}","${name}","X","1 SECRET LN","5551234567","private@example.com","${party}"`;

const CSV = [
  HEADER,
  row('11/03/2026', 'MECKLENBURG', 'US SENATE', 'Ada Lovelace', 'DEM'),
  row('11/03/2026', 'MECKLENBURG', 'US SENATE', 'Grace Hopper', 'REP'),
  row('03/03/2026', 'MECKLENBURG', 'US SENATE', 'Primary Only', 'REP'),
  row('11/03/2026', 'WAKE', 'US SENATE', 'Ada Lovelace', 'DEM'),
  row('11/03/2026', 'MECKLENBURG', 'NC HOUSE OF REPRESENTATIVES DISTRICT 098', 'Alan Turing', 'UNA'),
  row('11/03/2026', 'MECKLENBURG', 'MECKLENBURG COUNTY CLERK OF SUPERIOR COURT', 'Katherine Johnson', 'DEM'),
].join('\r\n');

const pack = {
  candidateGroups: [
    {
      id: 'us-senate',
      candidates: [
        { office: 'U.S. Senate', name: 'Ada Lovelace', party: 'Republican' },
        { office: 'U.S. Senate', name: 'Withdrawn Person', party: 'Green' },
      ],
    },
    { id: 'state-legislature', candidates: [{ office: 'NC House District 98', name: 'Alan Turing', party: 'Unaffiliated' }] },
  ],
} as unknown as BallotFile;

describe('NCSBE sync', () => {
  it('parses quoted CSV with commas, doubled quotes, and CRLF', () => {
    expect(parseCsv('"a","b, c"\r\n"d ""e""",f\n')).toEqual([
      ['a', 'b, c'],
      ['d "e"', 'f'],
    ]);
  });

  it('maps NCSBE contest names to VOTR offices', () => {
    expect(officeFor('US HOUSE OF REPRESENTATIVES DISTRICT 08', 'Mecklenburg')).toBe('U.S. House NC-8');
    expect(officeFor('NC SUPREME COURT ASSOCIATE JUSTICE SEAT 01', 'Mecklenburg')).toBe('NC Supreme Court Seat 01');
    expect(officeFor('NC COURT OF APPEALS JUDGE SEAT 3', 'Mecklenburg')).toBe('NC Court of Appeals Seat 03');
    expect(officeFor('NC STATE SENATE DISTRICT 37', 'Mecklenburg')).toBe('NC Senate District 37');
    expect(officeFor('NC HOUSE OF REPRESENTATIVES DISTRICT 098', 'Mecklenburg')).toBe('NC House District 98');
    expect(officeFor('DISTRICT ATTORNEY DISTRICT 26', 'Mecklenburg')).toBe('District Attorney (District 26)');
    expect(officeFor('MECKLENBURG COUNTY BOARD OF COMMISSIONERS AT-LARGE', 'Mecklenburg')).toBe('Mecklenburg Commissioners At-Large');
    expect(officeFor('MECKLENBURG COUNTY BOARD OF COMMISSIONERS DISTRICT 02', 'Mecklenburg')).toBe('Mecklenburg Commission District 2');
    expect(officeFor('MECKLENBURG COUNTY SHERIFF', 'Mecklenburg')).toBe('Mecklenburg Sheriff');
    expect(officeFor('NC SUPERIOR COURT JUDGE DISTRICT 26C SEAT 01', 'Mecklenburg')).toBe('NC Superior Court Judge District 26C Seat 01');
    expect(officeFor('NC DISTRICT COURT JUDGE DISTRICT 26 SEAT 06 (UNEXPIRED)', 'Mecklenburg')).toBe('NC District Court Judge District 26 Seat 06 (Unexpired)');
    expect(officeFor('MECKLENBURG COUNTY CLERK OF SUPERIOR COURT', 'Mecklenburg')).toBe('Mecklenburg Clerk of Superior Court');
    expect(officeFor('MECKLENBURG SOIL AND WATER CONSERVATION DISTRICT SUPERVISOR', 'Mecklenburg')).toBe('Mecklenburg Soil and Water Conservation District Supervisor');
    expect(officeFor('SOIL AND WATER', 'Mecklenburg')).toBeNull();
    expect(partyName('GRE')).toBe('Green');
    expect(partyName('')).toBe('Nonpartisan');
  });

  it('keeps only the county and election asked for, and never the contact columns', () => {
    const rows = officialCandidates(CSV, 'Mecklenburg', '2026-11-03');
    expect(rows.map((r) => r.name)).toEqual(['Ada Lovelace', 'Grace Hopper', 'Alan Turing', 'Katherine Johnson']);
    expect(JSON.stringify(rows)).not.toMatch(/SECRET|555|private@/);
  });

  it('fails loudly when NCSBE renames a column', () => {
    expect(() => officialCandidates('"date","county"\n', 'Mecklenburg', '2026-11-03')).toThrow(/no "election_dt" column/);
  });

  it('reports missing, extra, party changes, and uncovered contests', () => {
    const report = compare(pack, officialCandidates(CSV, 'Mecklenburg', '2026-11-03'));
    expect(report.missing.map((m) => m.name)).toEqual(['Grace Hopper']);
    expect(report.notOnList.map((m) => m.name)).toEqual(['Withdrawn Person']);
    expect(report.partyChanged).toEqual([{ office: 'U.S. Senate', name: 'Ada Lovelace', ours: 'Republican', official: 'Democratic' }]);
    expect(report.contestsNotCovered).toEqual([{ contest: 'MECKLENBURG COUNTY CLERK OF SUPERIOR COURT', candidates: ['Katherine Johnson'] }]);
    expect(hasDifferences(report)).toBe(true);
    const md = reportMarkdown(report, 'pack.json', 'https://example.org/list.csv', '2026-12-19');
    expect(md).toContain('- Mecklenburg County Clerk of Superior Court: Katherine Johnson');
    expect(md).toContain('VOTR says Republican, NCSBE says Democratic');
  });
});
