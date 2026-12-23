# Ballot data

The ballot is data, not code. Each election in each county is one JSON file, called a pack:

```
web/src/data/ballots/<election-id>/<county>.json
web/src/data/ballots/nc-general-2026/mecklenburg.json
```

The build bundles every pack. `web/src/data/ballot.ts` loads the packs, checks each one with `validateBallotFile` (`web/src/data/ballotFile.ts`) and gives the screens the races for a voter's county and districts. A pack that fails the check stops the build and fails CI.

## Shape

| Field | What it holds |
|-------|---------------|
| `formatVersion` | Always `1` for now. |
| `election` | `id`, `name`, `date` (YYYY-MM-DD), `type` (general, primary, runoff, special, municipal), `jurisdictionId` (OCD id), `pollHours`, `description`. Every pack in a build is for the same election. |
| `scope` | `electionId`, `stateId`, `countyId` (OCD ids). Each record gets this scope when it loads, so records don't repeat it. |
| `sampleBallot` | Optional. `title` and an https `url` for the board's printed sample ballot. |
| `provenance` | `lastVerified` (YYYY-MM-DD), `lastVerifiedLabel`, `sources` (plain-language list). |
| `deadlines` | Dates before Election Day: `electionId`, `name`, `date`, optional `hours`, `critical`. Don't list Election Day. It comes from `election`. |
| `candidateGroups` | Races grouped by role. Group ids are the same in every county: `us-senate`, `state-supreme-court`, `state-court-of-appeals`, `state-superior-court` (each candidate's `district` is the Superior Court district, e.g. `26C`), `state-district-court`, `us-house-<state>-<n>`, `state-legislature`, `local`. |
| `measures` | Amendments and bonds. `ballotQuestion` is the board's wording, word for word. `jurisdictionId` is whoever put the measure on the ballot (the state, county or city). |
| `notCovered` | Optional. Contests on the official ballot that this pack does not have yet: `office`, `seats`, `contests` (the board's names), and `district` or `someAreas` when only some voters have it. The ballot and the plan list them for the voter. Remove an entry when you add its race. |

Candidates carry `id`, `name`, `party`, `office`, `officeLevel`, `district`, `positions` (each with an https `source`), `sources` and `dataStatus`. Add `lastChecked` (YYYY-MM-DD) when a record was checked on a different day than the pack's `lastVerified`. The lookup filters by `office`. A U.S. House race is `U.S. House NC-12`, a state senate race starts with `NC Senate` and a county commission race contains `Commission District`. Those strings must match what the district maps return.

## The check rejects

- A position, source or sample ballot link that is not https.
- A duplicate id anywhere in the pack.
- A measure with fewer than two choices or no source.
- A group id outside the list above, or a county outside the pack's state.
- A scope or deadline for a different election than the pack's `election`.
- Election Day listed as a deadline.

The neutrality tests (loaded words, paired arguments, identical candidate fields) run on every pack too.

## Adding a county

1. Copy the Mecklenburg pack's shape into `ballots/<election-id>/<county>.json` with the new `scope.countyId`.
2. Fill races from the state board's candidate list and the county's sample ballot. Every claim needs a source.
3. Add the county's district maps and address pack (separate work, under `web/public/`).
4. Run `npm test` in `web/`. The check names every problem with its path, for example `us-senate[0].positions[1]: needs issueName, issueId, stance, and an https source`.

## Weekly check against the state board

`.github/workflows/ncsbe-sync.yml` runs every Monday, and on demand from the Actions tab. It downloads the NC State Board of Elections candidate list (`Candidate_Listing_<year>.csv` on the board's public download bucket) and compares it with every NC pack. The differences go in one open issue labeled `ncsbe-sync`: candidates missing from VOTR, candidates VOTR shows who are not on the list, party differences, and contests on the official list that VOTR does not show. The issue closes itself when the packs match.

The board's file also holds candidates' mailing addresses, phones and emails. The sync reads only the election date, county, contest, name on ballot and party (`web/src/sync/ncsbe.ts`), and it writes nothing to the repo.

Run it locally from `web/` with `npx vite-node scripts/ncsbe-sync.ts`.
