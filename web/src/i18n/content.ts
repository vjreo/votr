import { LANG } from './index';
import { DEADLINES_ES } from './strings';

/** A board deadline name in the voter's language. Unknown names stay as the board wrote them. */
export function deadlineName(name: string): string {
  return LANG === 'es' ? (DEADLINES_ES[name] ?? name) : name;
}

const ELECTION_NAMES_ES: Record<string, string> = {
  'nc-general-2026': 'Elección general de 2026',
};

/** The election's name in the voter's language. */
export function electionName(election: { id: string; name: string }): string {
  return LANG === 'es' ? (ELECTION_NAMES_ES[election.id] ?? election.name) : election.name;
}
