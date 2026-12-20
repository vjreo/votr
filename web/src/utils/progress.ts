import type { CandidatePick, MeasurePick } from './storage';
import { t } from '../i18n';

/** Where a voter is on one contest or question. */
export type ReviewStatus = 'saved' | 'deciding' | 'not-started';

export const STATUS_LABEL: Record<ReviewStatus, string> = {
  saved: t('statusDecided'),
  deciding: t('statusDeciding'),
  'not-started': t('statusToDecide'),
};

/**
 * A race is "saved" once the voter marks someone as likely, "deciding" when
 * they have marked anyone otherwise, and "not started" with no marks.
 */
export function contestStatus(candidateIds: string[], picks: CandidatePick[]): ReviewStatus {
  const mine = picks.filter((p) => candidateIds.includes(p.candidateId));
  if (mine.some((p) => p.leaning === 'likely')) return 'saved';
  if (mine.length > 0) return 'deciding';
  return 'not-started';
}

export function measureStatus(pick: MeasurePick | undefined): ReviewStatus {
  if (!pick) return 'not-started';
  return pick.leaning === 'undecided' ? 'deciding' : 'saved';
}

/** A contest counts as reviewed once it has any mark. */
export function isReviewed(status: ReviewStatus): boolean {
  return status !== 'not-started';
}

/** All-day calendar file for the given dates, built on the device. */
export function buildIcs(
  events: { name: string; date: string; note?: string }[],
  now: Date = new Date(),
): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const escape = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//VOTR//Voting plan//EN', 'CALSCALE:GREGORIAN'];
  for (const e of events) {
    const day = e.date.replace(/-/g, '');
    const next = new Date(`${e.date}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    const end = next.toISOString().slice(0, 10).replace(/-/g, '');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${day}-${e.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}@votr`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day}`,
      `DTEND;VALUE=DATE:${end}`,
      `SUMMARY:${escape(e.name)}`,
      ...(e.note ? [`DESCRIPTION:${escape(e.note)}`] : []),
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
