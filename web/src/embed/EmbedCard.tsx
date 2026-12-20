import { DEADLINES, ELECTION, electionPassedNote, formatDate, formatDaysLeft, formatShortDate, getDaysUntil } from '../data/ballot';
import { SITE_URL } from '../site';

/**
 * The card partners put on their own pages (newsrooms, libraries, civic groups).
 *
 * It never asks for an address. The voter types that in VOTR itself, in a new
 * tab, so the host page can't see it. The card only links out and shows dates.
 */
export default function EmbedCard({ now = new Date() }: { now?: Date }) {
  const next = DEADLINES.find((d) => d.critical && getDaysUntil(d.date, now) >= 0) ?? null;
  const passed = electionPassedNote(now);
  return (
    <article className="embed" aria-labelledby="embed-title">
      <p className="embed__brand">votr · nonpartisan</p>
      <h1 id="embed-title" className="embed__title">See what&apos;s on your Mecklenburg ballot</h1>
      <p className="embed__text">
        Every race and question, explained in plain words, with sources. VOTR never tells you how to vote.
      </p>
      <p className="embed__date" data-testid="embed-date">
        {next ? (
          <>
            <strong>{next.name}:</strong> {formatShortDate(next.date)} · {formatDaysLeft(getDaysUntil(next.date, now))}
          </>
        ) : passed ? (
          <>
            <strong>{ELECTION.name}</strong> was {formatDate(ELECTION.date)}. See the ballot and the official results.
          </>
        ) : (
          <>
            <strong>{ELECTION.name}:</strong> {formatDate(ELECTION.date)}
          </>
        )}
      </p>
      <a className="embed__cta" href={SITE_URL} target="_blank" rel="noopener">
        Look up my ballot
      </a>
      <p className="embed__fine">Opens VOTR in a new tab. Your address stays on your device.</p>
    </article>
  );
}
