import { NC_VOTER_SEARCH_URL, notCoveredForLocation } from '../data/ballot';
import type { UserLocation } from '../utils/storage';
import { t } from '../i18n';

/** Says which contests on the voter's official ballot VOTR does not have yet. Or, when it has them all, which ones it could not place. */
export default function MissingContests({
  location,
  className = '',
  open = false,
}: {
  location: UserLocation;
  className?: string;
  /** Show the list right away, for the plan people print. */
  open?: boolean;
}) {
  const { contests, atLeast } = notCoveredForLocation(location);
  if (!contests.length) return null;
  const list = (
    <ul>
      {contests.map((c) => {
        const note = [c.seats > 1 && t('missingSeats', { n: c.seats }), c.someAreas && t('missingSomeAreas')].filter(Boolean);
        return (
          <li key={c.office}>
            <span lang="en">{c.office}</span>
            {note.length > 0 && ` (${note.join(', ')})`}
          </li>
        );
      })}
    </ul>
  );
  return (
    <section className={`missing ${className}`.trim()} aria-labelledby="missing-title">
      <h2 id="missing-title" className="missing__title">{t(atLeast ? 'missingTitle' : 'unplacedTitle')}</h2>
      <p>{atLeast ? t('missingText', { n: atLeast }) : t('unplacedText')}</p>
      {open ? (
        list
      ) : (
        <details>
          <summary>{t(atLeast ? 'missingList' : 'unplacedList')}</summary>
          {list}
        </details>
      )}
      <p>
        <a href={NC_VOTER_SEARCH_URL} target="_blank" rel="noopener noreferrer">
          {t('missingSample')}
        </a>
      </p>
    </section>
  );
}
