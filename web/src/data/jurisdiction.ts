/**
 * Jurisdiction and election ids for the bundled ballot.
 *
 * Ids follow the public OCD-ID pattern
 * (https://github.com/opencivicdata/ocd-division-ids). That is a naming
 * scheme, not an API call: nothing here leaves the device.
 *
 * Mecklenburg is the only county pack today. A second county adds its own
 * county id and its own records; the screens stay the same.
 */

export const US = 'ocd-division/country:us';
export const STATE_NC = `${US}/state:nc`;
export const COUNTY_MECKLENBURG = `${STATE_NC}/county:mecklenburg`;
export const PLACE_CHARLOTTE = `${STATE_NC}/place:charlotte`;

const OCD_ID = /^ocd-division\/country:us(\/[a-z_]+:[a-z0-9_~.-]+)*$/;

export function isOcdId(id: string): boolean {
  return OCD_ID.test(id);
}

export type ElectionType = 'general' | 'primary' | 'runoff' | 'special' | 'municipal';

export interface Election {
  /** Stable id. Saved data and ballot records point at it. */
  id: string;
  name: string;
  /** Election Day, YYYY-MM-DD. */
  date: string;
  type: ElectionType;
  /** Who holds the election: the state for a statewide general. */
  jurisdictionId: string;
  /** Polling-place hours on Election Day, as the board publishes them. */
  pollHours?: string;
  description: string;
}

/** Where a ballot record belongs: which election, which state, which county pack. */
export interface BallotScope {
  electionId: string;
  stateId: string;
  /** The county ballot pack the record was compiled for. */
  countyId: string;
}

/** Stamp the same scope on every record in a list. */
export function scoped<T extends object>(scope: BallotScope, records: T[]): (T & BallotScope)[] {
  return records.map((record) => ({ ...record, ...scope }));
}

/** Keep the records for one election in one county pack. */
export function inScope<T extends BallotScope>(
  records: T[],
  where: { electionId: string; countyId: string }
): T[] {
  return records.filter((r) => r.electionId === where.electionId && r.countyId === where.countyId);
}
