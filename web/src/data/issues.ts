/**
 * Issues a voter can say they care about, and which offices on the
 * Mecklenburg ballot have a hand in each one.
 *
 * Neutral by design: an issue is a topic, never a position. We map an
 * issue to an office by what the office can do (its powers), never by
 * what any candidate says. Nothing here ranks or matches candidates.
 */

import { LANG } from '../i18n';
import { ISSUES_ES, MEASURE_SHORT_NAMES_ES } from '../i18n/strings';

export interface Issue {
  id: string;
  name: string;
  /** One plain line on what the topic covers. */
  blurb: string;
  /** Office explainer ids (see OFFICES in offices.ts). */
  officeIds: string[];
  /** Ballot measure ids that are about this topic. */
  measureIds: string[];
}

const ISSUES_EN: Issue[] = [
  {
    id: 'housing',
    name: 'Housing costs',
    blurb: 'What rent and home prices do to your monthly budget.',
    officeIds: ['meck-commission-atlarge', 'meck-commission-district', 'nc-house', 'nc-senate', 'us-house', 'us-senate'],
    measureIds: ['clt-bonds-housing-2026', 'nc-amend-property-tax-2026'],
  },
  {
    id: 'taxes',
    name: 'Taxes',
    blurb: 'What you pay, and who decides where it goes.',
    officeIds: ['meck-commission-atlarge', 'meck-commission-district', 'nc-house', 'nc-senate', 'us-house', 'us-senate'],
    measureIds: ['nc-amend-income-tax-2026', 'nc-amend-property-tax-2026'],
  },
  {
    id: 'schools',
    name: 'Schools',
    blurb: 'How local public schools are funded, built and run.',
    officeIds: ['meck-commission-atlarge', 'meck-commission-district', 'nc-house', 'nc-senate'],
    measureIds: [],
  },
  {
    id: 'safety',
    name: 'Public safety',
    blurb: 'Policing, the county jail and how crimes are charged.',
    officeIds: ['meck-sheriff', 'meck-da', 'meck-commission-atlarge', 'meck-commission-district', 'nc-house', 'nc-senate'],
    measureIds: [],
  },
  {
    id: 'getting-around',
    name: 'Getting around',
    blurb: 'Roads, buses, light rail and sidewalks.',
    officeIds: ['nc-house', 'nc-senate', 'us-house', 'us-senate'],
    measureIds: ['clt-bonds-transportation-2026', 'clt-bonds-neighborhood-2026'],
  },
  {
    id: 'courts',
    name: 'Courts & justice',
    blurb: 'Judges, prosecutors and how cases are handled.',
    officeIds: ['nc-supreme', 'nc-appeals', 'nc-superior', 'nc-district-court', 'meck-da', 'meck-clerk'],
    measureIds: [],
  },
  {
    id: 'voting',
    name: 'How we vote',
    blurb: 'Who can vote, how, and how elections are run.',
    officeIds: ['nc-house', 'nc-senate', 'nc-supreme', 'us-house', 'us-senate'],
    measureIds: ['nc-amend-photo-id-2026'],
  },
];

/** Issue cards in the voter's language. Ids and mappings never change with language. */
export const ISSUES: Issue[] = LANG === 'es' ? ISSUES_EN.map((i) => ({ ...i, ...ISSUES_ES[i.id] })) : ISSUES_EN;

const ISSUE_IDS = new Set(ISSUES.map((issue) => issue.id));

export function isIssueId(value: unknown): value is string {
  return typeof value === 'string' && ISSUE_IDS.has(value);
}

export function issueById(id: string): Issue | undefined {
  return ISSUES.find((issue) => issue.id === id);
}

export interface SortedItem {
  /** Ballot office name, or measure id for a measure. */
  key: string;
  kind: 'office' | 'measure';
  issueIds: string[];
}

/**
 * Order ballot items by how many of the voter's issues they touch.
 * Ties keep ballot order. Items touching none are left out: the full
 * ballot is always shown below, unsorted.
 */
export function sortByIssues(
  chosen: string[],
  offices: { office: string; officeId: string | null }[],
  measureIds: string[]
): SortedItem[] {
  const picked = ISSUES.filter((issue) => chosen.includes(issue.id));
  const items: SortedItem[] = [];
  for (const row of offices) {
    if (!row.officeId) continue;
    const ids = picked.filter((issue) => issue.officeIds.includes(row.officeId!)).map((issue) => issue.id);
    if (ids.length) items.push({ key: row.office, kind: 'office', issueIds: ids });
  }
  for (const id of measureIds) {
    const ids = picked.filter((issue) => issue.measureIds.includes(id)).map((issue) => issue.id);
    if (ids.length) items.push({ key: id, kind: 'measure', issueIds: ids });
  }
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => b.item.issueIds.length - a.item.issueIds.length || a.index - b.index)
    .map(({ item }) => item);
}

/** Short names for measures in the sorted list. The full official wording stays on the card. */
const MEASURE_SHORT_NAMES_EN: Record<string, string> = {
  'nc-amend-photo-id-2026': 'Photo ID amendment',
  'nc-amend-income-tax-2026': 'Income tax cap amendment',
  'nc-amend-property-tax-2026': 'Property tax limit amendment',
  'clt-bonds-transportation-2026': 'Charlotte transportation bonds',
  'clt-bonds-housing-2026': 'Charlotte housing bonds',
  'clt-bonds-neighborhood-2026': 'Charlotte neighborhood bonds',
};

export const MEASURE_SHORT_NAMES: Record<string, string> = LANG === 'es' ? { ...MEASURE_SHORT_NAMES_EN, ...MEASURE_SHORT_NAMES_ES } : MEASURE_SHORT_NAMES_EN;
