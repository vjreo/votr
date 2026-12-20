/**
 * Usage (from web/): npx vite-node scripts/ncsbe-sync.ts [report.md]
 * Compares every ballot pack with the NCSBE candidate list and prints a report.
 * Writes the report to the given path, and exits 0 either way.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { assertBallotFile } from '../src/data/ballotFile';
import { candidateListUrl, compare, hasDifferences, officialCandidates, reportMarkdown } from '../src/sync/ncsbe';

const root = join(import.meta.dirname, '..', 'src', 'data', 'ballots');
const packs = readdirSync(root).flatMap((e) =>
  readdirSync(join(root, e)).filter((f) => f.endsWith('.json')).map((f) => join(root, e, f)),
);

const csvCache = new Map<string, string>();
async function csvFor(year: string): Promise<string> {
  if (!csvCache.has(year)) {
    const res = await fetch(candidateListUrl(year));
    if (!res.ok) throw new Error(`NCSBE candidate list for ${year}: HTTP ${res.status}`);
    csvCache.set(year, await res.text());
  }
  return csvCache.get(year)!;
}

const today = new Date().toISOString().slice(0, 10);
const parts: string[] = [];
let differences = false;
for (const path of packs) {
  const pack = assertBallotFile(JSON.parse(readFileSync(path, 'utf8')), path);
  if (!pack.scope.stateId.endsWith('/state:nc')) continue;
  const year = pack.election.date.slice(0, 4);
  const county = pack.scope.countyId.split('county:')[1].replace(/_/g, ' ');
  const official = officialCandidates(await csvFor(year), county, pack.election.date);
  const report = compare(pack, official);
  differences ||= hasDifferences(report);
  const rel = relative(join(import.meta.dirname, '..', '..'), path);
  parts.push(`## ${rel}\n\n${reportMarkdown(report, rel, candidateListUrl(year), today)}`);
}
const body = parts.join('\n\n');
console.log(body);
if (process.argv[2]) writeFileSync(process.argv[2], body + '\n');
if (process.env.GITHUB_OUTPUT) writeFileSync(process.env.GITHUB_OUTPUT, `differences=${differences}\n`, { flag: 'a' });
