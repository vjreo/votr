/**
 * The stops on the ballot map. Every race and question on a voter's ballot
 * belongs to exactly one stop; races for the same office share one.
 *
 * Neutral by design: stops run in a fixed order, a stop is about what an
 * office does, and a visit counts the same whether or not the voter decided.
 * The quick questions are about powers only, never a candidate or a party.
 * Their facts come from the sourced explainers in offices.ts.
 */
import { LANG } from '../i18n';
import { STOPS_ES } from '../i18n/strings';
import { officeIdFromBallotOffice } from './offices';
import { ISSUES } from './issues';
import { getCandidatesForLocation, measuresForLocation } from './ballot';
import bonds from '../assets/city/city-bonds.svg';
import commission from '../assets/city/commission.svg';
import commissionDistrict from '../assets/city/commission-district.svg';
import sheriff from '../assets/city/sheriff.svg';
import soil from '../assets/city/soil-water.svg';
import clerk from '../assets/city/clerk.svg';
import da from '../assets/city/district-attorney.svg';
import district from '../assets/city/district-court.svg';
import superior from '../assets/city/superior-court.svg';
import appeals from '../assets/city/appeals-court.svg';
import supreme from '../assets/city/supreme-court.svg';
import ncHouse from '../assets/city/nc-house.svg';
import ncSenate from '../assets/city/nc-senate.svg';
import questions from '../assets/city/state-questions.svg';
import usHouse from '../assets/city/us-house.svg';
import usSenate from '../assets/city/us-senate.svg';

export const REGIONS = ['city', 'county', 'courts', 'state', 'nation'] as const;
export type Region = (typeof REGIONS)[number];

export interface QuizAnswer {
  text: string;
  reply: string;
  right?: true;
}

export interface StopDef {
  id: string;
  region: Region;
  name: string;
  /** The voter's part, in one line: "You hire this person to…" or "You decide whether…". */
  hire: string;
  /** What the badge says. */
  badge: string;
  /** Its building on the map. */
  art: string;
  officeId?: string;
  quiz: { question: string; answers: QuizAnswer[] };
}

/** In road order: closest to home first, then out to the nation. */
const STOPS_EN: StopDef[] = [
  {
    id: 'city-bonds', region: 'city', name: 'City bonds', badge: 'Read the fine print', art: bonds,
    hire: 'You decide whether the city borrows money for these projects.',
    quiz: {
      question: 'If a bond question passes, what can the city do?',
      answers: [
        { text: 'Borrow money for the projects it names', reply: 'Yes. A yes vote lets Charlotte borrow up to the amount in the question, and pay it back with interest.', right: true },
        { text: 'Raise the sales tax', reply: 'No. A bond question is only about borrowing for the projects it names.' },
        { text: 'Add a city council seat', reply: 'No. A bond question is only about borrowing for the projects it names.' },
      ],
    },
  },
  {
    id: 'commission', region: 'county', name: 'County Commission', badge: 'Follow the money', art: commission, officeId: 'meck-commission-atlarge',
    hire: 'You hire these people to set the county property tax rate and the county budget.',
    quiz: {
      question: 'Which of these does the County Commission set?',
      answers: [
        { text: 'What is taught in class', reply: 'No. The elected school board runs the schools. The commission helps pay for them.' },
        { text: 'The county property tax rate', reply: 'Yes. It sets the rate when it adopts the county budget each year.', right: true },
        { text: 'The rules inside the county jail', reply: 'No. The Sheriff runs the jail, and is elected separately.' },
      ],
    },
  },
  {
    id: 'commission-district', region: 'county', name: 'Commission district', badge: 'Find your district', art: commissionDistrict, officeId: 'meck-commission-district',
    hire: 'You hire this person to represent your district when the county votes on taxes and the budget.',
    quiz: {
      question: 'Who adopts the county budget?',
      answers: [
        { text: 'Your district’s commissioner alone', reply: 'Not alone. Your district has one of nine seats, and the whole board adopts the budget.' },
        { text: 'The Sheriff', reply: 'No. The Sheriff runs the jail. The commission adopts the budget.' },
        { text: 'All nine commissioners together', reply: 'Yes. Six district members and three at-large members decide together.', right: true },
      ],
    },
  },
  {
    id: 'sheriff', region: 'county', name: 'Sheriff', badge: 'Keeper of the keys', art: sheriff, officeId: 'meck-sheriff',
    hire: 'You hire this person to run the county jail and keep the courthouse secure.',
    quiz: {
      question: 'Which of these does the Sheriff run?',
      answers: [
        { text: 'The county jail', reply: 'Yes. The Sheriff also handles courthouse security and serves civil papers.', right: true },
        { text: 'Charlotte’s city police', reply: 'No. That is a city department. The Sheriff patrols parts of the county outside city police areas.' },
        { text: 'The criminal trial calendar', reply: 'No. The District Attorney sets that.' },
      ],
    },
  },
  {
    id: 'soil-water', region: 'county', name: 'Soil and Water', badge: 'Know your creeks', art: soil, officeId: 'meck-soil-water',
    hire: 'You hire these people to protect the county’s soil and water.',
    quiz: {
      question: 'What lands on this board’s desk?',
      answers: [
        { text: 'Your property tax rate', reply: 'No. The County Commission sets that.' },
        { text: 'Speeding tickets', reply: 'No. Those go to District Court.' },
        { text: 'Contracts for conservation programs', reply: 'Yes. It also sets local soil and water priorities at public meetings.', right: true },
      ],
    },
  },
  {
    id: 'clerk', region: 'courts', name: 'Clerk of Superior Court', badge: 'File it under known', art: clerk, officeId: 'meck-clerk',
    hire: 'You hire this person to keep the court’s records and handle wills and guardianships.',
    quiz: {
      question: 'Who handles it when a will goes through court?',
      answers: [
        { text: 'The Sheriff', reply: 'No. The Sheriff’s office serves civil papers, but the Clerk handles wills.' },
        { text: 'The Clerk of Superior Court', reply: 'Yes. The Clerk acts as judge of probate, with duties over estates and guardianships.', right: true },
        { text: 'The County Commission', reply: 'No. The commission adopts the county budget and tax rate.' },
      ],
    },
  },
  {
    id: 'district-attorney', region: 'courts', name: 'District Attorney', badge: 'Case by case', art: da, officeId: 'meck-da',
    hire: 'You hire this person to decide which criminal cases go to court, and to prosecute them.',
    quiz: {
      question: 'What does the District Attorney decide?',
      answers: [
        { text: 'Who wins a civil lawsuit', reply: 'No. The District Attorney handles criminal cases, not civil lawsuits.' },
        { text: 'County tax policy', reply: 'No. The County Commission sets the county tax rate.' },
        { text: 'Which criminal cases to prosecute', reply: 'Yes. The office also prepares the criminal trial calendar.', right: true },
      ],
    },
  },
  {
    id: 'district-court', region: 'courts', name: 'District Court judges', badge: 'Everyday court', art: district, officeId: 'nc-district-court',
    hire: 'You hire these people to decide everyday cases, like traffic tickets and child custody.',
    quiz: {
      question: 'Which of these happens in District Court?',
      answers: [
        { text: 'A child custody case', reply: 'Yes. Divorce, custody and child support cases are all heard here.', right: true },
        { text: 'A felony trial', reply: 'No. Those go to Superior Court.' },
        { text: 'A vote on a new state law', reply: 'No. The NC House and NC Senate pass state laws.' },
      ],
    },
  },
  {
    id: 'superior-court', region: 'courts', name: 'Superior Court judge', badge: 'All rise', art: superior, officeId: 'nc-superior',
    hire: 'You hire this person to run felony trials and larger civil cases.',
    quiz: {
      question: 'Which case would be tried here?',
      answers: [
        { text: 'A small claim for $5,000', reply: 'No. Most small claims start with a magistrate in District Court.' },
        { text: 'A felony', reply: 'Yes. This court hears all felony cases, and civil cases over $25,000.', right: true },
        { text: 'A divorce', reply: 'No. District Court handles divorces.' },
      ],
    },
  },
  {
    id: 'appeals-court', region: 'courts', name: 'Court of Appeals', badge: 'Check the homework', art: appeals, officeId: 'nc-appeals',
    hire: 'You hire these people to check whether trial courts applied the law correctly.',
    quiz: {
      question: 'What does this court do with a case?',
      answers: [
        { text: 'Tries it again with a new jury', reply: 'No. It decides questions of law, not facts.' },
        { text: 'Files the charges', reply: 'No. The District Attorney decides on criminal charges.' },
        { text: 'Checks that the law was applied correctly', reply: 'Yes. Usually three judges review the case together.', right: true },
      ],
    },
  },
  {
    id: 'supreme-court', region: 'courts', name: 'NC Supreme Court', badge: 'The last word', art: supreme, officeId: 'nc-supreme',
    hire: 'You hire this person to help settle what North Carolina law means.',
    quiz: {
      question: 'Who can overrule this court on what state law means?',
      answers: [
        { text: 'No other court', reply: 'Yes. On questions of North Carolina law, there is no further appeal.', right: true },
        { text: 'The Court of Appeals', reply: 'No. That court is one step below this one.' },
        { text: 'The District Court', reply: 'No. Trial courts have to follow this court’s rulings.' },
      ],
    },
  },
  {
    id: 'nc-house', region: 'state', name: 'NC House', badge: 'Our house', art: ncHouse, officeId: 'nc-house',
    hire: 'You hire this person to write state laws and the state budget.',
    quiz: {
      question: 'Which of these does the NC House vote on?',
      answers: [
        { text: 'Treaties with other countries', reply: 'No. The U.S. Senate votes on treaties.' },
        { text: 'State money for schools', reply: 'Yes. It helps set the formula that pays for classrooms here.', right: true },
        { text: 'The county property tax rate', reply: 'No. The County Commission sets that rate.' },
      ],
    },
  },
  {
    id: 'nc-senate', region: 'state', name: 'NC Senate', badge: 'One in fifty', art: ncSenate, officeId: 'nc-senate',
    hire: 'You hire this person to write state laws and the state budget.',
    quiz: {
      question: 'Who passes the state budget?',
      answers: [
        { text: 'The NC Senate on its own', reply: 'Not on its own. The NC House has to pass it too.' },
        { text: 'The NC Senate and the NC House', reply: 'Yes. The two houses pass the state budget together.', right: true },
        { text: 'The NC Supreme Court', reply: 'No. Courts do not write the budget.' },
      ],
    },
  },
  {
    id: 'state-questions', region: 'state', name: 'State questions', badge: 'For or against', art: questions,
    hire: 'You decide whether these changes go into the state constitution.',
    quiz: {
      question: 'What would these questions change?',
      answers: [
        { text: 'Charlotte’s city rules', reply: 'No. These go to voters across the whole state.' },
        { text: 'Who represents you', reply: 'No. Those are the other stops on your map.' },
        { text: 'The state constitution', reply: 'Yes. Each one is a proposed amendment, and voters have the say.', right: true },
      ],
    },
  },
  {
    id: 'us-house', region: 'nation', name: 'U.S. House', badge: 'Your seat in D.C.', art: usHouse, officeId: 'us-house',
    hire: 'You hire this person to write federal laws and vote on the federal budget.',
    quiz: {
      question: 'How often is this seat up for election?',
      answers: [
        { text: 'Every 2 years', reply: 'Yes. Every seat in the House is up every two years.', right: true },
        { text: 'Every 4 years', reply: 'No. It comes up twice as often as that.' },
        { text: 'Every 6 years', reply: 'No. That is a U.S. Senate term.' },
      ],
    },
  },
  {
    id: 'us-senate', region: 'nation', name: 'U.S. Senate', badge: 'Two per state', art: usSenate, officeId: 'us-senate',
    hire: 'You hire this person to write federal laws and vote on judges and treaties.',
    quiz: {
      question: 'Which of these does only the Senate do?',
      answers: [
        { text: 'Start federal tax bills', reply: 'No. Those start in the U.S. House.' },
        { text: 'Confirm federal judges', reply: 'Yes. The Senate votes on judges. The House does not.', right: true },
        { text: 'Set your county tax rate', reply: 'No. The County Commission sets that.' },
      ],
    },
  },
];

/** Names and badges in the voter's language. The quick questions stay in English, like the office explainers. */
export const STOPS: StopDef[] = LANG === 'es' ? STOPS_EN.map((s) => ({ ...s, ...STOPS_ES[s.id] })) : STOPS_EN;

const STOP_IDS = new Set(STOPS_EN.map((s) => s.id));
export function isStopId(value: unknown): value is string {
  return typeof value === 'string' && STOP_IDS.has(value);
}

/** The stop one race or question belongs to. */
export function stopIdFor(item: { office: string } | { measureType: string }): string | null {
  if ('measureType' in item) return item.measureType === 'bond' ? 'city-bonds' : 'state-questions';
  const officeId = officeIdFromBallotOffice(item.office);
  return STOPS_EN.find((s) => s.officeId === officeId)?.id ?? null;
}

export interface Stop<T> extends StopDef {
  items: T[];
}

/** This ballot's stops, in road order. Stops with nothing on the ballot are left out. */
export function groupIntoStops<T>(items: T[], stopOf: (item: T) => string | null): Stop<T>[] {
  return STOPS.map((s) => ({ ...s, items: items.filter((i) => stopOf(i) === s.id) })).filter((s) => s.items.length > 0);
}

/** Names of the voter's issues this stop has a hand in, by what the office can do. */
export function issuesAtStop(stop: StopDef, measureIds: string[], chosen: string[]): string[] {
  return ISSUES.filter(
    (i) =>
      chosen.includes(i.id) &&
      ((stop.officeId && i.officeIds.includes(stop.officeId)) || i.measureIds.some((m) => measureIds.includes(m))),
  ).map((i) => i.name);
}

/** A stop the voter finished, or finished undecided and wants to come back to. */
export type Visit = 'done' | 'flagged';
export type StopState = Visit | 'open';

/** Deciding everything at a stop finishes it, however the voter got there. */
export function stopState(visit: Visit | undefined, decided: number, total: number): StopState {
  if (total > 0 && decided === total) return 'done';
  return visit ?? 'open';
}

/** A location's stops without the voter's picks, for screens that only show the road. */
export function stopsForLocation(location: Parameters<typeof getCandidatesForLocation>[0]) {
  const offices = [...new Set(getCandidatesForLocation(location).map((c) => c.office))];
  const { statewide, local } = measuresForLocation(location);
  const items = [
    ...offices.map((office) => ({ stop: stopIdFor({ office }), measureId: null as string | null })),
    ...[...statewide, ...local].map((m) => ({ stop: stopIdFor({ measureType: m.type }), measureId: m.id as string | null })),
  ];
  return groupIntoStops(items, (i) => i.stop);
}
