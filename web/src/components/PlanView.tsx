import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  ELECTION,
  DEADLINES,
  NC_VOTER_SEARCH_URL,
  OFFICIAL_SOURCES,
  electionPassedNote,
  formatDate,
  formatShortDate,
  getDaysUntil,
  type BallotMeasure,
  type Candidate,
} from '../data/ballot';
import type { CandidatePick, MeasurePick, UserLocation } from '../utils/storage';
import MissingContests from './MissingContests';
import { planLink } from '../utils/sharePlan';
import { buildIcs, contestStatus, measureStatus, STATUS_LABEL, type ReviewStatus } from '../utils/progress';
import { t } from '../i18n';
import { deadlineName, electionName } from '../i18n/content';

interface Props {
  location: UserLocation;
  contests: { office: string; candidates: Candidate[] }[];
  measures: BallotMeasure[];
  candidatePicks: CandidatePick[];
  measurePicks: MeasurePick[];
}

const CANDIDATE_WORD: Record<CandidatePick['leaning'], string> = {
  likely: t('leanLikely'),
  considering: t('leanDeciding'),
  unlikely: t('leanProbablyNot'),
};

const MEASURE_WORD: Record<MeasurePick['leaning'], string> = {
  for: t('for'),
  against: t('against'),
  undecided: t('notSureShort'),
};

function deadline(name: string) {
  return DEADLINES.find((d) => d.name === name);
}

export default function PlanView({ location, contests, measures, candidatePicks, measurePicks }: Props) {
  const [show, setShow] = useState(false);
  const [shareNote, setShareNote] = useState('');

  // A printed plan is for the voter's own hand, so it shows the leanings, then puts the screen back.
  const showRef = useRef(show);
  showRef.current = show;
  useEffect(() => {
    let before = false;
    const onBefore = () => {
      before = showRef.current;
      flushSync(() => setShow(true));
    };
    const onAfter = () => setShow(before);
    window.addEventListener('beforeprint', onBefore);
    window.addEventListener('afterprint', onAfter);
    return () => {
      window.removeEventListener('beforeprint', onBefore);
      window.removeEventListener('afterprint', onAfter);
    };
  }, []);

  const sharePlan = async () => {
    const url = planLink(location, { candidatePicks, measurePicks }, window.location.href);
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    try {
      if (nav.share) {
        await nav.share({ title: t('sharePlanTitle'), url });
        setShareNote('');
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareNote(t('shareCopied'));
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setShareNote(t('shareFailed'));
    }
  };
  const headingRef = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    headingRef.current?.focus();
  }, []);

  const registration = deadline('Voter Registration');
  const earlyStart = deadline('Early Voting Begins');
  const earlyEnd = deadline('Early Voting Ends');
  const electionDay = deadline('Election Day');
  const upcoming = DEADLINES.filter((d) => getDaysUntil(d.date) >= 0);
  const passedNote = electionPassedNote();

  const downloadCalendar = () => {
    const ics = buildIcs(
      upcoming.map((d) => ({
        name: `${deadlineName(d.name)} (${electionName(ELECTION)})`,
        date: d.date,
        note: d.hours ? `${d.hours}. Confirm at ${NC_VOTER_SEARCH_URL}` : `Confirm at ${NC_VOTER_SEARCH_URL}`,
      })),
    );
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'votr-dates.ics';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const rows: { key: string; label: string; status: ReviewStatus; detail: string }[] = [
    ...contests.map((c) => {
      const ids = c.candidates.map((x) => x.id);
      const marked = c.candidates
        .map((x) => ({ x, pick: candidatePicks.find((p) => p.candidateId === x.id) }))
        .filter((m) => m.pick);
      return {
        key: c.office,
        label: c.office,
        status: contestStatus(ids, candidatePicks),
        detail: marked.map((m) => `${CANDIDATE_WORD[m.pick!.leaning]}: ${m.x.name}`).join(' · '),
      };
    }),
    ...measures.map((m) => {
      const pick = measurePicks.find((p) => p.measureId === m.id);
      return {
        key: m.id,
        label: m.shortTitle,
        status: measureStatus(pick),
        detail: pick ? MEASURE_WORD[pick.leaning] : '',
      };
    }),
  ];
  const marked = rows.filter((r) => r.status !== 'not-started');

  return (
    <div className="plan">
      <header className="plan__header">
        <h1 ref={headingRef} tabIndex={-1} className="plan__title">{t('myVotingPlan')}</h1>
        <p className="plan__sub">{t('builtOnDevice')}</p>
      </header>

      <main className="plan__content">
        <section className="plan__election" aria-labelledby="plan-election">
          <div className="plan__election-top">
            <h2 id="plan-election" className="plan__election-name">{electionName(ELECTION)}</h2>
            <span className="plan__election-date">{formatDate(ELECTION.date)}</span>
          </div>
          {passedNote && <p className="plan__passed">{passedNote}</p>}
          <dl className="plan__dates">
            {registration && (
              <div>
                <dt>{t('registerBy')}</dt>
                <dd>{formatShortDate(registration.date)}</dd>
              </div>
            )}
            {earlyStart && earlyEnd && (
              <div>
                <dt>{t('earlyVoting')}</dt>
                <dd>{formatShortDate(earlyStart.date)}–{formatShortDate(earlyEnd.date)}</dd>
              </div>
            )}
            {electionDay?.hours && (
              <div>
                <dt>{t('pollsOpen')}</dt>
                <dd>{electionDay.hours.split(' to ')[0]}</dd>
              </div>
            )}
          </dl>
          {upcoming.length > 0 && (
            <button type="button" className="plan__calendar" onClick={downloadCalendar}>
              {t('addToCalendar')}
            </button>
          )}
        </section>

        <section aria-labelledby="plan-before">
          <h2 id="plan-before" className="plan__kicker">{t('beforeYouGo')}</h2>
          <div className="plan__links">
            <a className="plan__link" href={NC_VOTER_SEARCH_URL} target="_blank" rel="noopener noreferrer">
              <span className="plan__link-title">{t('findPollingPlace')}</span>
              <span className="plan__link-sub">{t('voterSearchSub')}</span>
            </a>
            <a className="plan__link" href={OFFICIAL_SOURCES.ncVoterId} target="_blank" rel="noopener noreferrer">
              <span className="plan__link-title">{t('bringPhotoId')}</span>
              <span className="plan__link-sub">{t('whichIds')}</span>
            </a>
          </div>
        </section>

        <section aria-labelledby="plan-leanings">
          <div className="plan__kicker-row">
            <h2 id="plan-leanings" className="plan__kicker">{t('myLeanings')}</h2>
            {marked.length > 0 && (
              <button
                type="button"
                className="plan__toggle"
                aria-pressed={show}
                onClick={() => setShow((v) => !v)}
              >
                {show ? t('hide') : t('show')}
              </button>
            )}
          </div>
          <ul className="plan__list">
            {rows.map((r) => (
              <li key={r.key} className="plan__row">
                <span className="plan__row-label" lang="en">{r.label}</span>
                {r.status === 'not-started' ? (
                  <span className="status-pill status-pill--not-started">{STATUS_LABEL['not-started']}</span>
                ) : show ? (
                  <span className="plan__detail">{r.detail}</span>
                ) : (
                  <span className={`status-pill status-pill--${r.status}`}>
                    {STATUS_LABEL[r.status]}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <MissingContests location={location} className="plan__missing" open />
          <div className="plan__actions">
            <button type="button" className="btn btn--secondary btn--full plan__print" onClick={() => window.print()}>
              {t('printPdf')}
            </button>
            {marked.length > 0 && (
              <button type="button" className="btn btn--secondary btn--full plan__share" onClick={sharePlan}>
                {t('sendPlan')}
              </button>
            )}
          </div>
          <p className="plan__share-note" role="status">{shareNote}</p>
        </section>
      </main>

      <style>{`
        .plan {
          padding: var(--space-5);
          padding-top: max(var(--space-5), env(safe-area-inset-top, 0px));
        }
        .plan__header, .plan__content {
          max-width: var(--content-width-md);
          margin: 0 auto;
        }
        .plan__title { font-size: var(--text-3xl); line-height: 1.1; }
        .plan__title:focus { outline: none; }
        .plan__title:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 4px; }
        .plan__sub { color: var(--color-text-secondary); font-size: var(--text-sm); margin-top: var(--space-1); }
        .plan__content { display: flex; flex-direction: column; gap: var(--space-6); margin-top: var(--space-5); }
        .plan__election {
          --color-focus: #fff;
          background: var(--color-text-primary);
          color: var(--color-text-inverse);
          border-radius: var(--radius-xl);
          padding: var(--space-5);
          display: flex;
          flex-direction: column;
          gap: var(--space-3);
        }
        .plan__election-top { display: flex; justify-content: space-between; align-items: baseline; gap: var(--space-3); flex-wrap: wrap; }
        .plan__election-name { font-size: var(--text-xl); }
        .plan__election-date, .plan__passed { font-size: var(--text-sm); color: #c9cbd3; }
        .plan__dates { display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); gap: var(--space-2); }
        .plan__dates div { background: #2a2d35; border-radius: var(--radius-md); padding: var(--space-3); }
        .plan__dates dt { font-size: var(--text-xs); color: #c9cbd3; }
        .plan__dates dd { font-weight: 700; font-size: var(--text-sm); }
        .plan__calendar {
          min-height: var(--tap-target-min);
          border-radius: var(--radius-md);
          background: var(--color-bg);
          color: var(--color-text-primary);
          font-weight: 700;
        }
        .plan__kicker {
          font-family: var(--font-family);
          font-size: var(--text-xs);
          font-weight: 700;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--color-text-secondary);
          margin-bottom: var(--space-2);
        }
        .plan__kicker-row { display: flex; justify-content: space-between; align-items: center; }
        .plan__toggle { color: var(--color-accent); font-weight: 700; font-size: var(--text-sm); min-height: var(--tap-target-min); padding: 0 var(--space-2); }
        .plan__links { display: flex; flex-direction: column; gap: var(--space-2); }
        .plan__link {
          display: flex;
          flex-direction: column;
          gap: 2px;
          background: var(--color-surface);
          border: 1px solid var(--color-border-light);
          border-radius: var(--radius-md);
          padding: var(--space-3) var(--space-4);
          text-decoration: none;
          color: var(--color-text-primary);
        }
        .plan__link:hover { border-color: var(--color-accent); }
        .plan__link-title { font-weight: 700; }
        .plan__link-sub { font-size: var(--text-xs); color: var(--color-text-secondary); }
        .plan__list {
          list-style: none;
          background: var(--color-surface);
          border: 1px solid var(--color-border-light);
          border-radius: var(--radius-md);
        }
        .plan__row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: var(--space-3);
          padding: var(--space-3) var(--space-4);
          font-size: var(--text-sm);
        }
        .plan__row + .plan__row { border-top: 1px solid var(--color-border-light); }
        .plan__row-label { font-weight: 600; }
        .plan__detail { text-align: right; color: var(--color-text-secondary); }
        .plan__missing { margin-top: var(--space-3); break-inside: avoid; }
        .plan__print { margin-top: var(--space-3); }
        .plan__actions { display: flex; flex-direction: column; gap: var(--space-2); margin-top: var(--space-3); }
        .plan__print { margin-top: 0; }
        .plan__share-note { font-size: var(--text-sm); color: var(--color-text-secondary); margin-top: var(--space-2); min-height: 1em; }
        @media print {
          .bottom-nav, .plan__calendar, .plan__toggle, .plan__actions, .plan__share-note { display: none !important; }
          .plan { padding: 0; }
          .plan__election { background: none; color: #000; border: 1px solid #000; }
          .plan__election-date, .plan__passed, .plan__dates dt { color: #000; }
          .plan__dates div { background: none; border: 1px solid #999; }
          .plan__link { border-color: #999; }
          .plan__link::after { content: attr(href); font-size: 10px; color: #333; word-break: break-all; }
          .plan__row { break-inside: avoid; }
        }
      `}</style>
    </div>
  );
}
