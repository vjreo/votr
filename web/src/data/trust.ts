import { LOCALE } from '../i18n';

/**
 * Trust work a voter can see: where to report a mistake, and what changed.
 * A nonpartisan guide earns reach by being checkable.
 */

const REPO = 'https://github.com/vjreo/votr';

/** A prefilled GitHub issue form. `item` names the candidate, measure, or screen. */
export function correctionUrl(item?: string): string {
  const params = new URLSearchParams({ template: 'correction.yml' });
  if (item) {
    params.set('title', `Correction: ${item}`);
    params.set('item', item);
  }
  return `${REPO}/issues/new?${params.toString()}`;
}

export interface ChangelogEntry {
  date: string; // YYYY-MM-DD
  text: string;
}

/** Voter-facing changes, newest first. Add a line with every release that changes content or behavior. */
export const CHANGELOG: ChangelogEntry[] = [
  { date: '2027-01-02', text: 'Swiping the issue cards is smoother, and a quick flick now counts.' },
  { date: '2027-01-01', text: 'Your ballot is now a road map. Each office is a stop with a quick question, and the road ends at the polls. The full list is still one tap away.' },
  { date: '2027-01-01', text: 'New look: a clean city seen from above, on every screen. Buildings fill with color as you visit each stop, and your neighbors come outside. The ballot information did not change.' },
  { date: '2026-12-23', text: 'Added the 29 Mecklenburg races that were missing: 13 judge seats, 9 NC House districts, 5 county commission districts, clerk of court, and soil and water supervisor.' },
  { date: '2026-12-19', text: 'Picks are saved per county and election, so a second county can be added without mixing ballots.' },
  { date: '2026-12-16', text: 'The ballot is a checklist with one race or question per screen.' },
  { date: '2026-12-15', text: 'New look. Start with the issues you care about, compare candidates side by side, and build My plan.' },
  { date: '2026-11-15', text: 'Measure titles now use the words printed on the Mecklenburg sample ballot. Official results come from the NC State Board of Elections file, with no projections.' },
  { date: '2026-10-24', text: 'Candidate positions were re-checked against official sources.' },
  { date: '2026-10-08', text: 'Plain-language explainers for each office and measure, with sources.' },
  { date: '2026-10-07', text: 'Address lookup runs on your device using Mecklenburg County address points.' },
];

export function formatChangelogDate(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString(LOCALE, { month: 'long', day: 'numeric', year: 'numeric' });
}
