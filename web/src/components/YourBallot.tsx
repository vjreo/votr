import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { UserLocation, CandidatePick, MeasurePick } from '../App';
import {
  ELECTION,
  DEADLINES,
  measuresForLocation,
  NC_VOTER_SEARCH_URL,
  OFFICIAL_SOURCES,
  DATA_PROVENANCE,
  getCandidatesForLocation,
  sortCandidatesAlphabetically,
  electionPassedNote,
  MECKLENBURG_SAMPLE_BALLOT,
  getNextCriticalDeadline,
  getDaysUntil,
  formatDaysLeft,
  formatDaysShort,
  formatDate,
  formatShortDate,
  formatMoney,
  type Candidate,
  type BallotMeasure,
} from '../data/ballot';
import { DISTRICTS_ATTRIBUTION } from '../utils/lookup';
import CandidateDetail from './CandidateDetail';
import ShareVotr from './ShareVotr';
import ResultsView from './ResultsView';
import RaceContext from './RaceContext';
import { explainerForMeasure, pairedArguments, officeIdFromBallotOffice } from '../data/offices';
import { ISSUES, MEASURE_SHORT_NAMES, sortByIssues } from '../data/issues';
import JargonText from './Term';
import CompareView, { canCompare } from './CompareView';
import PlanView from './PlanView';
import { DistrictChips } from './DistrictRows';
import { contestStatus, measureStatus, STATUS_LABEL, type ReviewStatus } from '../utils/progress';
import './YourBallot.css';
import { CHANGELOG, correctionUrl, formatChangelogDate } from '../data/trust';
import { COUNTING_ON } from '../pwa/pageCount';

interface Props {
  location: UserLocation;
  candidatePicks: CandidatePick[];
  measurePicks: MeasurePick[];
  /** Issue ids the voter kept; [] if they skipped. */
  issues?: string[];
  onEditIssues?: () => void;
  onChangeAddress: () => void;
  onCandidatePick: (candidateId: string, leaning: CandidatePick['leaning'] | null) => void;
  onMeasurePick: (measureId: string, leaning: MeasurePick['leaning'] | null) => void;
  onClearAll: () => void;
}

const LEVEL_CONFIG: Record<string, { label: string; short: string; order: number }> = {
  federal: { label: 'Federal Offices', short: 'Federal', order: 1 },
  state: { label: 'State Courts', short: 'Courts', order: 2 },
  state_legislature: { label: 'State Legislature', short: 'State', order: 3 },
  local: { label: 'County & Local', short: 'Local', order: 4 },
};

export interface ContestGroup {
  level: string;
  label: string;
  contests: { office: string; candidates: Candidate[] }[];
}

/** Group races by office level and sort candidates A–Z by last name. */
export function groupCandidates(candidates: Candidate[]): ContestGroup[] {
  const byLevel: Record<string, Record<string, Candidate[]>> = {};

  for (const c of candidates) {
    const level = c.officeLevel;
    const office = c.office;
    if (!byLevel[level]) byLevel[level] = {};
    if (!byLevel[level][office]) byLevel[level][office] = [];
    byLevel[level][office].push(c);
  }

  return Object.entries(byLevel)
    .map(([level, offices]) => ({
      level,
      label: LEVEL_CONFIG[level]?.label || level,
      contests: Object.entries(offices)
        .map(([office, cands]) => ({ 
          office, 
          // Sort candidates alphabetically by last name for neutral display
          candidates: sortCandidatesAlphabetically(cands)
        }))
        .sort((a, b) => a.office.localeCompare(b.office)),
    }))
    .sort((a, b) => {
      const orderA = LEVEL_CONFIG[a.level]?.order || 99;
      const orderB = LEVEL_CONFIG[b.level]?.order || 99;
      return orderA - orderB;
    });
}

export default function YourBallot({
  location,
  candidatePicks,
  measurePicks,
  issues = [],
  onEditIssues,
  onChangeAddress,
  onCandidatePick,
  onMeasurePick,
  onClearAll,
}: Props) {
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [compareOffice, setCompareOffice] = useState<string | null>(null);
  const [view, setView] = useState<View>('ballot');
  /** The race or question shown on its own screen, and the order Next follows. */
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [queue, setQueue] = useState<string[] | null>(null);
  const returnFocusId = useRef<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [view, selectedCandidate, compareOffice, openKey]);

  useLayoutEffect(() => {
    if (selectedCandidate || compareOffice || openKey || view !== 'ballot') return;
    const id = returnFocusId.current;
    if (!id) return;
    returnFocusId.current = null;
    const focusTarget = () => {
      const node = document.getElementById(id);
      if (!node) return;
      node.classList.add('is-focus-restored');
      node.addEventListener('blur', () => node.classList.remove('is-focus-restored'), { once: true });
      // A mouse click on Back would otherwise hide the ring. The class
      // draws it even when the browser treats the focus as a pointer.
      node.focus({ focusVisible: true } as FocusOptions);
    };
    focusTarget();
    // A mouse click removes the Back button. Browsers then move focus
    // after this layout effect, so restore the trigger once more.
    const timer = window.setTimeout(focusTarget, 0);
    return () => window.clearTimeout(timer);
  }, [view, selectedCandidate, compareOffice, openKey]);

  const candidates = getCandidatesForLocation(location);
  const contestGroups = groupCandidates(candidates);
  const { statewide: statewideMeasures, local: bonds } = measuresForLocation(location);
  const nextDeadline = getNextCriticalDeadline();
  const passedNote = electionPassedNote();

  const getCandidatePick = (id: string) => candidatePicks.find(p => p.candidateId === id);
  const getMeasurePick = (id: string) => measurePicks.find(p => p.measureId === id);
  const hasAnyPicks = candidatePicks.length > 0 || measurePicks.length > 0;

  const statusOf = (contest: { candidates: Candidate[] }) =>
    contestStatus(contest.candidates.map((c) => c.id), candidatePicks);

  // One progress segment and one tab per section of the ballot.
  const sections = [
    ...contestGroups.map((g) => ({
      id: `section-${g.level}`,
      label: g.label,
      short: LEVEL_CONFIG[g.level]?.short ?? g.label,
      total: g.contests.length,
      reviewed: g.contests.filter((c) => statusOf(c) === 'saved').length,
    })),
    {
      id: 'section-questions',
      label: 'Statewide Questions',
      short: 'Questions',
      total: statewideMeasures.length,
      reviewed: statewideMeasures.filter((m) => measureStatus(getMeasurePick(m.id)) === 'saved').length,
    },
    ...(bonds.length > 0
      ? [{
          id: 'section-bonds',
          label: 'Charlotte Bond Votes',
          short: 'Bonds',
          total: bonds.length,
          reviewed: bonds.filter((m) => measureStatus(getMeasurePick(m.id)) === 'saved').length,
        }]
      : []),
  ];
  const totalContests = sections.reduce((n, s) => n + s.total, 0);
  const totalReviewed = sections.reduce((n, s) => n + s.reviewed, 0);

  const allContests = contestGroups.flatMap((g) => g.contests);
  const sortedByIssue = sortByIssues(
    issues,
    allContests.map((c) => ({ office: c.office, officeId: officeIdFromBallotOffice(c.office) })),
    [...statewideMeasures, ...bonds].map((m) => m.id)
  );
  const keptIssues = ISSUES.filter((i) => issues.includes(i.id));

  // One row per race or question, in ballot order.
  const items: BallotItem[] = [
    ...contestGroups.flatMap((g) =>
      g.contests.map((contest) => ({
        key: raceKey(contest.office),
        section: `section-${g.level}`,
        label: contest.office,
        meta: contest.candidates.length === 1 ? '1 running' : `${contest.candidates.length} running`,
        status: statusOf(contest),
        contest,
      }))
    ),
    ...statewideMeasures.map((measure) => ({
      key: measureKey(measure.id),
      section: 'section-questions',
      label: MEASURE_SHORT_NAMES[measure.id] ?? measure.shortTitle,
      meta: 'For or against',
      status: measureStatus(getMeasurePick(measure.id)),
      measure,
    })),
    ...bonds.map((measure) => ({
      key: measureKey(measure.id),
      section: 'section-bonds',
      label: MEASURE_SHORT_NAMES[measure.id] ?? measure.shortTitle,
      meta: measure.principal ? formatMoney(measure.principal) : 'Yes or no',
      status: measureStatus(getMeasurePick(measure.id)),
      measure,
      isBond: true,
    })),
  ];
  const sortedKeys = sortedByIssue.map((item) =>
    item.kind === 'office' ? raceKey(item.key) : measureKey(item.key)
  );
  const openItem = (key: string, order: string[] | null = null) => {
    returnFocusId.current = rowId(key);
    setQueue(order);
    setOpenKey(key);
  };

  const openCandidate = (candidate: Candidate, focusId?: string) => {
    if (focusId) returnFocusId.current = focusId;
    setSelectedCandidate(candidate);
  };

  if (selectedCandidate) {
    const pick = getCandidatePick(selectedCandidate.id);
    return (
      <CandidateDetail
        candidate={selectedCandidate}
        pick={pick}
        location={location}
        onBack={() => setSelectedCandidate(null)}
        onPick={(leaning) => onCandidatePick(selectedCandidate.id, leaning)}
        backTo={compareOffice ? `${compareOffice} comparison` : 'ballot'}
      />
    );
  }

  if (compareOffice) {
    const contest = contestGroups.flatMap((g) => g.contests).find((c) => c.office === compareOffice);
    if (contest) {
      return (
        <CompareView
          office={contest.office}
          candidates={contest.candidates}
          picks={candidatePicks}
          onBack={() => setCompareOffice(null)}
          onOpenCandidate={(c) => openCandidate(c)}
        />
      );
    }
  }

  if (view === 'results') {
    return <ResultsView location={location} onBack={() => setView('ballot')} />;
  }

  const nav = (
    <BottomNav
      view={view}
      onSelect={(next) => {
        setOpenKey(null);
        setQueue(null);
        returnFocusId.current = next === 'ballot' ? null : `nav-${next}`;
        setView(next);
      }}
    />
  );

  const current = openKey && view === 'ballot' ? items.find((i) => i.key === openKey) : undefined;
  if (current) {
    const order = queue ?? items.map((i) => i.key);
    const at = order.indexOf(current.key);
    const nextKey = at >= 0 && at < order.length - 1 ? order[at + 1] : null;
    const prevKey = at > 0 ? order[at - 1] : null;
    const close = () => {
      returnFocusId.current = rowId(current.key);
      setOpenKey(null);
      setQueue(null);
    };
    return (
      <div className="item with-nav">
        <header className="item__top">
          <button type="button" className="item__back" onClick={close}>
            <ChevronLeftIcon /> Your ballot
          </button>
          <span className="item__count">
            {queue ? 'Your issues' : 'Ballot'} · {at + 1} of {order.length}
          </span>
        </header>
        <main className="item__main" key={current.key}>
          {current.contest && (
            <RaceScreen
              contest={current.contest}
              status={current.status}
              location={location}
              getPick={getCandidatePick}
              onCompare={() => {
                returnFocusId.current = null;
                setCompareOffice(current.contest!.office);
              }}
              onOpenCandidate={(c) => openCandidate(c)}
            />
          )}
          {current.measure && (
            <MeasureCard
              measure={current.measure}
              pick={getMeasurePick(current.measure.id)}
              onPick={(leaning) => onMeasurePick(current.measure!.id, leaning)}
              showAmount={current.isBond}
              asScreen
            />
          )}
        </main>
        <div className="item__steps">
          {prevKey && (
            <button type="button" className="item__step" onClick={() => setOpenKey(prevKey)}>
              Previous
            </button>
          )}
          {nextKey ? (
            <button type="button" className="item__step item__step--next" onClick={() => setOpenKey(nextKey)}>
              Next: {items.find((i) => i.key === nextKey)?.label}
            </button>
          ) : (
            <button type="button" className="item__step item__step--next" onClick={close}>
              Back to your ballot
            </button>
          )}
        </div>
        {nav}
      </div>
    );
  }


  if (view === 'dates') {
    return (
      <div className="with-nav">
        <DatesView onBack={() => setView('ballot')} />
        {nav}
      </div>
    );
  }

  if (view === 'plan') {
    return (
      <div className="with-nav">
        <PlanView
          location={location}
          contests={contestGroups.flatMap((g) => g.contests)}
          measures={[...statewideMeasures, ...bonds]}
          candidatePicks={candidatePicks}
          measurePicks={measurePicks}
        />
        {nav}
      </div>
    );
  }

  if (view === 'settings') {
    return (
      <div className="with-nav">
        <SettingsView
          onBack={() => setView('ballot')}
          onClearAll={onClearAll}
          hasAnyPicks={hasAnyPicks}
        />
        {nav}
      </div>
    );
  }

  return (
    <div className="ballot with-nav">
      <header className="ballot__header">
        <a href="#ballot-main" className="skip-link">Skip to ballot</a>
        <div className="ballot__header-top">
          <h1 className="ballot__title">Your ballot</h1>
          <div className="ballot__header-actions">
            <button
              id="open-results"
              className="ballot__action-btn"
              onClick={() => {
                returnFocusId.current = 'open-results';
                setView('results');
              }}
              aria-label="Official results"
            >
              <ResultsIcon />
            </button>
          </div>
        </div>

        <button
          className="ballot__location"
          onClick={onChangeAddress}
        >
          <MapPinIcon />
          <span className="ballot__location-copy">
            <span className="ballot__location-text">{location.address}</span>
            <span className="ballot__location-change">Change</span>
          </span>
        </button>

        <DistrictChips location={location} />

        {nextDeadline && (
          <div className="ballot__deadline">
            <ClockIcon />
            <div className="ballot__deadline-content">
              <span className="ballot__deadline-label">{nextDeadline.name}</span>
              <span className="ballot__deadline-date">
                {formatShortDate(nextDeadline.date)}
                {nextDeadline.hours ? ` · ${nextDeadline.hours}` : ''}
                {' · '}
                {formatDaysLeft(getDaysUntil(nextDeadline.date))}
              </span>
            </div>
          </div>
        )}
        {!nextDeadline && passedNote && (
          <p className="ballot__passed" role="status">{passedNote}</p>
        )}

        <div className="ballot__progress">
          <div className="ballot__progress-row">
            <span className="ballot__progress-count">
              {totalReviewed} of {totalContests} decided
            </span>
            <span className="ballot__progress-private">
              <LockIcon />
              Saved on this device
            </span>
          </div>
          <div
            className="ballot__progress-bar"
            style={{ gridTemplateColumns: sections.map((s) => `${s.total}fr`).join(' ') }}
            aria-hidden="true"
          >
            {sections.map((s) => (
              <span key={s.id} className="ballot__progress-seg">
                <span
                  className="ballot__progress-fill"
                  style={{ width: `${s.total ? (s.reviewed / s.total) * 100 : 0}%` }}
                />
              </span>
            ))}
          </div>
        </div>
      </header>

      <nav className="ballot__tabs" aria-label="Ballot sections">
        {sections.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="ballot__tab">
            {s.short}
          </a>
        ))}
      </nav>

      <main id="ballot-main" className="ballot__content">
        <section className="ballot__section">
          <div className="ballot__election-card">
            <h2 className="ballot__election-name">{ELECTION.name}</h2>
            <p className="ballot__election-date">{formatDate(ELECTION.date)}</p>
          </div>
        </section>

        <section className="ballot__section matters" aria-labelledby="matters-title">
          <div className="matters__head">
            <h2 id="matters-title" className="matters__title">
              {keptIssues.length ? 'Start with what matters to you' : 'Want a shortcut?'}
            </h2>
            {onEditIssues && keptIssues.length > 0 && (
              <button type="button" className="matters__edit" onClick={onEditIssues}>
                Edit<span className="visually-hidden"> my issues</span>
              </button>
            )}
          </div>
          {keptIssues.length === 0 ? (
            <div className="matters__empty">
              <p>Pick the issues you care about and we’ll put the races that touch them up top.</p>
              {onEditIssues && (
                <button type="button" className="matters__start" onClick={onEditIssues}>
                  Pick my issues
                </button>
              )}
            </div>
          ) : (
            <>
              <ul className="matters__chips" aria-label="Your issues">
                {keptIssues.map((issue) => (
                  <li key={issue.id} className="matters__chip">{issue.name}</li>
                ))}
              </ul>
              {sortedKeys.length > 0 && (
                <button
                  type="button"
                  className="matters__go"
                  onClick={() => openItem(sortedKeys[0], sortedKeys)}
                >
                  Go through the {sortedKeys.length} that touch these
                </button>
              )}
              {sortedByIssue.length === 0 && (
                <p className="matters__none">None of your issues map to a race on this ballot.</p>
              )}
              <p className="matters__note">
                Picked by what each office handles, not by who is running. Every race is still below, in ballot order.
              </p>
            </>
          )}
        </section>

        {/* One row per race or question. Each opens on its own screen. */}
        {sections.map((section) => {
          const rows = items.filter((item) => item.section === section.id);
          if (!rows.length) return null;
          return (
            <section
              key={section.id}
              id={section.id}
              className="ballot__section"
              aria-labelledby={`${section.id}-title`}
            >
              <h3 id={`${section.id}-title`} className="ballot__section-title">{section.label}</h3>
              <ul className="rows">
                {rows.map((item) => (
                  <li key={item.key}>
                    <button
                      type="button"
                      id={rowId(item.key)}
                      className="row"
                      onClick={() => openItem(item.key)}
                    >
                      <span className={`row__dot row__dot--${item.status}`} aria-hidden="true">
                        {item.status === 'saved' && <CheckIcon />}
                      </span>
                      <span className="row__text">
                        <span className="row__name">{item.label}</span>
                        <span className="row__meta">
                          {item.meta}
                          <span className="visually-hidden">, {STATUS_LABEL[item.status]}</span>
                        </span>
                      </span>
                      <ChevronRightIcon />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}

        <section className="ballot__section">
          <p className="ballot__footer-links">
            <a
              href={NC_VOTER_SEARCH_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Confirm with the state
            </a>
          </p>
        </section>

        <section className="ballot__section">
          <details className="ballot__sources">
            <summary>Sources</summary>
            <p>
              Ballot data: {DATA_PROVENANCE.sources.join('; ')}. Last verified{' '}
              {DATA_PROVENANCE.lastVerifiedLabel}.
            </p>
            <p>{DISTRICTS_ATTRIBUTION.summary} Last checked {DISTRICTS_ATTRIBUTION.lastCheckedLabel}.</p>
            <p className="ballot__data-links">
              <a href={OFFICIAL_SOURCES.ncVoterSearch} target="_blank" rel="noopener noreferrer">
                NCSBE Voter Search
              </a>
              <a href={OFFICIAL_SOURCES.meckBoe} target="_blank" rel="noopener noreferrer">
                Mecklenburg BOE
              </a>
            </p>
          </details>
        </section>

        <div className="ballot__share">
          <ShareVotr />
        </div>

        <footer className="ballot__footer">
          <p>Nonpartisan. We never tell you who to vote for.</p>
        </footer>
      </main>

      {nav}
    </div>
  );
}

interface BallotItem {
  key: string;
  section: string;
  label: string;
  meta: string;
  status: ReviewStatus;
  contest?: { office: string; candidates: Candidate[] };
  measure?: BallotMeasure;
  isBond?: boolean;
}

const raceKey = (office: string) => `race:${office}`;
const measureKey = (id: string) => `measure:${id}`;
const rowId = (key: string) =>
  `row-${key.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase()}`;

/** One race on its own screen: what the office does, who is running, compare. */
function RaceScreen({
  contest,
  status,
  location,
  getPick,
  onCompare,
  onOpenCandidate,
}: {
  contest: { office: string; candidates: Candidate[] };
  status: ReviewStatus;
  location: UserLocation;
  getPick: (id: string) => CandidatePick | undefined;
  onCompare: () => void;
  onOpenCandidate: (candidate: Candidate) => void;
}) {
  const headingRef = useFocusHeading();
  return (
    <article className="ballot__race" aria-label={contest.office}>
      <div className="ballot__office-block">
        <div className="ballot__office-top">
          <h1 ref={headingRef} tabIndex={-1} className="ballot__office item__title">
            <JargonText text={contest.office} />
          </h1>
          <span className={`status-pill status-pill--${status}`}>
            {status === 'saved' && <CheckIcon />}
            {STATUS_LABEL[status]}
          </span>
        </div>
        <RaceContext office={contest.office} location={location} />
        {canCompare(contest.candidates) && (
          <button type="button" className="ballot__compare" onClick={onCompare}>
            Compare side by side
            <span className="visually-hidden"> for {contest.office}</span>
            <ChevronRightIcon />
          </button>
        )}
        <p className="item__hint">Tap a candidate to mark your leaning. Only you can see it.</p>
      </div>
      <div className="ballot__candidates">
        {contest.candidates.map((candidate) => {
          const pick = getPick(candidate.id);
          return (
            <button
              key={candidate.id}
              id={`candidate-${candidate.id}`}
              className={`ballot__candidate ${pick ? 'ballot__candidate--picked' : ''}`}
              onClick={() => onOpenCandidate(candidate)}
            >
              <div className="ballot__candidate-info">
                <span className="ballot__candidate-name">{candidate.name}</span>
                <span className="ballot__candidate-party">{candidate.party}</span>
                {pick && <span className="visually-hidden">marked as {pick.leaning}</span>}
              </div>
              {pick && (
                <span className={`ballot__pick-badge ballot__pick-badge--${pick.leaning}`} aria-hidden="true">
                  {pick.leaning === 'likely' ? '✓' : pick.leaning === 'considering' ? '?' : '–'}
                </span>
              )}
              <ChevronRightIcon aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </article>
  );
}

type View = 'ballot' | 'plan' | 'dates' | 'settings' | 'results';

function BottomNav({ view, onSelect }: { view: View; onSelect: (view: View) => void }) {
  const items: { id: View; label: string; icon: JSX.Element }[] = [
    { id: 'ballot', label: 'Ballot', icon: <BallotIcon /> },
    { id: 'plan', label: 'My plan', icon: <PlanIcon /> },
    { id: 'dates', label: 'Dates', icon: <CalendarIcon /> },
    { id: 'settings', label: 'Settings', icon: <SettingsIcon /> },
  ];
  return (
    <nav className="bottom-nav" aria-label="Main">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          id={`nav-${item.id}`}
          className={`bottom-nav__item${view === item.id ? ' bottom-nav__item--active' : ''}`}
          aria-current={view === item.id ? 'page' : undefined}
          onClick={() => onSelect(item.id)}
        >
          {item.icon}
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

function useFocusHeading(enabled = true) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (enabled) ref.current?.focus({ preventScroll: true });
  }, [enabled]);
  return ref;
}

function SettingsView({
  onBack,
  onClearAll,
  hasAnyPicks,
}: {
  onBack: () => void;
  onClearAll: () => void;
  hasAnyPicks: boolean;
}) {
  const [showConfirm, setShowConfirm] = useState(false);
  const headingRef = useFocusHeading();

  const handleClear = () => {
    onClearAll();
    onBack();
  };

  return (
    <div className="settings">
      <header className="settings__header">
        <button className="settings__back" onClick={onBack} aria-label="Go back to ballot">
          <ChevronLeftIcon />
          <span>Back to ballot</span>
        </button>
        <h1 ref={headingRef} tabIndex={-1} className="settings__title">Settings</h1>
      </header>

      <main className="settings__content">
        <section className="settings__section">
          <h2 className="settings__section-title">Your Privacy</h2>
          <div className="settings__card">
            <div className="settings__privacy-icon">
              <LockIcon />
            </div>
            <h3 className="settings__card-title">Everything stays on your device</h3>
            <p className="settings__card-desc">
              Your address, your picks, and how you're leaning — all stored only on this phone or computer. No account, no sign-up, no tracking cookies.{COUNTING_ON ? ' We count page visits, and that count never includes your address or picks.' : ' Nothing is sent to any server.'}
            </p>
            <p className="settings__card-desc">
              Share this link with friends — each device is completely independent.
            </p>
          </div>
        </section>

        <section className="settings__section" aria-labelledby="settings-trust">
          <h2 id="settings-trust" className="settings__section-title">Corrections and changes</h2>
          <div className="settings__card">
            <p className="settings__card-desc">
              Ballot data last verified {DATA_PROVENANCE.lastVerifiedLabel}. If something is wrong, missing, or reads as one-sided, tell us with a source and we will fix it.
            </p>
            <a className="btn btn--secondary btn--full" href={correctionUrl()} target="_blank" rel="noopener noreferrer">
              Report a correction
            </a>
            <h3 className="settings__card-title settings__changes-title">What changed</h3>
            <ul className="settings__changes">
              {CHANGELOG.map((e) => (
                <li key={e.date + e.text}>
                  <time dateTime={e.date}>{formatChangelogDate(e.date)}</time>
                  <span>{e.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="settings__section">
          <h2 className="settings__section-title">Your Data</h2>
          {hasAnyPicks ? (
            <div className="settings__card">
              {!showConfirm ? (
                <>
                  <p className="settings__card-desc">
                    Want to start fresh? This will clear your saved address and all your picks.
                  </p>
                  <button
                    className="btn btn--secondary btn--full"
                    onClick={() => setShowConfirm(true)}
                  >
                    Clear my picks
                  </button>
                </>
              ) : (
                <>
                  <p className="settings__card-desc settings__card-desc--warning">
                    Are you sure? This will remove your address and all the candidates and measures you've marked.
                  </p>
                  <div className="settings__confirm-buttons">
                    <button
                      className="btn btn--secondary"
                      onClick={() => setShowConfirm(false)}
                    >
                      Cancel
                    </button>
                    <button
                      className="btn btn--danger"
                      onClick={handleClear}
                    >
                      Yes, clear everything
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="settings__card">
              <p className="settings__card-desc">
                You haven't saved any picks yet. When you mark candidates or measures, they'll be stored here on your device.
              </p>
            </div>
          )}
        </section>
      </main>

          </div>
  );
}

function DatesView({ onBack }: { onBack: () => void }) {
  const headingRef = useFocusHeading();
  return (
    <div className="dates">
      <header className="dates__header">
        <button className="dates__back" onClick={onBack} aria-label="Go back to ballot">
          <ChevronLeftIcon />
          <span>Back to ballot</span>
        </button>
        <h1 ref={headingRef} tabIndex={-1} className="dates__title">Key Dates</h1>
        <p className="dates__subtitle">From the NC State Board of Elections</p>
      </header>

      <main className="dates__content">
        {DEADLINES.map((d) => {
          const days = getDaysUntil(d.date);
          const isPast = days < 0;
          const isSoon = days > 0 && days <= 3;

          return (
            <div
              key={d.date}
              className={`dates__item ${isPast ? 'dates__item--past' : ''} ${d.critical ? 'dates__item--critical' : ''}`}
            >
              <div className="dates__date">
                <span className="dates__month">{formatShortDate(d.date).split(' ')[0]}</span>
                <span className="dates__day">{formatShortDate(d.date).split(' ')[1]}</span>
              </div>
              <div className="dates__info">
                <span className="dates__name">{d.name}</span>
                {d.hours && <span className="dates__hours">{d.hours}</span>}
                {!isPast && (
                  <span className={`dates__countdown ${isSoon ? 'dates__countdown--soon' : ''}`}>
                    {formatDaysShort(days)}
                  </span>
                )}
                {isPast && <span className="dates__countdown">Passed</span>}
              </div>
            </div>
          );
        })}
      </main>

          </div>
  );
}

function MeasureCard({
  measure,
  pick,
  onPick,
  showAmount,
  asScreen,
}: {
  measure: BallotMeasure;
  pick?: MeasurePick;
  onPick: (leaning: MeasurePick['leaning'] | null) => void;
  showAmount?: boolean;
  /** On its own screen: the title is the page heading and takes focus. */
  asScreen?: boolean;
}) {
  const headingRef = useFocusHeading(asScreen);
  const isBond = measure.type === 'bond';
  const civic = explainerForMeasure(measure.id);
  const cases = pairedArguments(civic);
  const yesLabel = isBond ? 'A yes vote' : 'A for vote';
  const noLabel = isBond ? 'A no vote' : 'An against vote';
  const titleId = `measure-${measure.id}`;

  const handlePick = (leaning: MeasurePick['leaning']) => {
    if (pick?.leaning === leaning) {
      onPick(null);
    } else {
      onPick(leaning);
    }
  };

  return (
    <article className="measure" aria-labelledby={titleId}>
      <div className="measure__header">
        {asScreen ? (
          <div>
            <h1 id={titleId} ref={headingRef} tabIndex={-1} className="item__title">
              {MEASURE_SHORT_NAMES[measure.id] ?? measure.shortTitle}
            </h1>
            <p className="measure__title measure__title--sub">{measure.shortTitle}</p>
          </div>
        ) : (
          <h4 id={titleId} className="measure__title">{measure.shortTitle}</h4>
        )}
        {showAmount && measure.principal && (
          <span className="measure__amount">{formatMoney(measure.principal)}</span>
        )}
      </div>
      <p className="measure__title-source">
        Title as printed on the{' '}
        <a href={MECKLENBURG_SAMPLE_BALLOT.url} target="_blank" rel="noopener noreferrer">
          {MECKLENBURG_SAMPLE_BALLOT.title}
        </a>
        .
      </p>

      <p className="measure__lead">{civic?.oneLiner || measure.ballotQuestion}</p>

      {civic && (civic.yesMeans || civic.noMeans) && (
        <dl className="measure__effects">
          {civic.yesMeans && (
            <div>
              <dt>{yesLabel}</dt>
              <dd>{civic.yesMeans}</dd>
            </div>
          )}
          {civic.noMeans && (
            <div>
              <dt>{noLabel}</dt>
              <dd>{civic.noMeans}</dd>
            </div>
          )}
        </dl>
      )}

      {cases && (
        <div className="measure__cases">
          {cases.draft && <p className="measure__draft">Draft for review</p>}
          <h5 className="measure__kicker">Each side&apos;s case</h5>
          <section className="measure__case">
            <h5 className="measure__case-label">Case for</h5>
            {cases.for.map((claim) => (
              <p key={claim.text} className="measure__claim">
                {claim.text}{' '}
                <a href={claim.source.url} target="_blank" rel="noopener noreferrer">
                  {claim.source.title}
                </a>
              </p>
            ))}
          </section>
          <section className="measure__case">
            <h5 className="measure__case-label">Case against</h5>
            {cases.against.map((claim) => (
              <p key={claim.text} className="measure__claim">
                {claim.text}{' '}
                <a href={claim.source.url} target="_blank" rel="noopener noreferrer">
                  {claim.source.title}
                </a>
              </p>
            ))}
          </section>
        </div>
      )}

      {civic && civic.localImpact.length > 0 && (
        <>
          <h5 className="measure__kicker">Easy to miss</h5>
          <ul className="measure__impact">
            {civic.localImpact.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </>
      )}

      {!civic && measure.explanation && (
        <p className="measure__explanation">{measure.explanation}</p>
      )}

      {measure.estimatedTaxImpact && (
        <p className="measure__tax">Estimated tax impact: {measure.estimatedTaxImpact}</p>
      )}

      {civic?.projectListUrl && (
        <p className="measure__source-line">
          <a href={civic.projectListUrl} target="_blank" rel="noopener noreferrer">
            City project list
          </a>
        </p>
      )}

      {civic && (
        <p className="measure__source-line">
          <a href={civic.source.url} target="_blank" rel="noopener noreferrer">
            {civic.source.title}
          </a>
          <span className="measure__checked">Checked {civic.lastChecked}</span>
        </p>
      )}

      <details className="measure__official">
        <summary>Official ballot wording</summary>
        <p>{measure.ballotQuestion}</p>
      </details>
      <p className="measure__correction">
        <a href={correctionUrl(measure.shortTitle)} target="_blank" rel="noopener noreferrer">
          See a mistake? Report a correction
        </a>
      </p>

      <div className="measure__picks">
        <span className="measure__picks-label" id={`${titleId}-lean`}>I&apos;m leaning:</span>
        <div className="measure__pick-buttons" role="group" aria-labelledby={`${titleId}-lean`}>
          {(['for', 'against'] as const).map((option) => {
            const isSelected = pick?.leaning === option;
            const label = isBond
              ? (option === 'for' ? 'Yes' : 'No')
              : (option === 'for' ? 'For' : 'Against');
            return (
              <button
                key={option}
                type="button"
                className={`measure__pick-btn ${isSelected ? 'measure__pick-btn--selected' : ''}`}
                aria-pressed={isSelected}
                onClick={() => handlePick(option)}
              >
                {label}
              </button>
            );
          })}
          <button
            type="button"
            className={`measure__pick-btn ${pick?.leaning === 'undecided' ? 'measure__pick-btn--selected' : ''}`}
            aria-pressed={pick?.leaning === 'undecided'}
            onClick={() => handlePick('undecided')}
          >
            Not sure
          </button>
        </div>
      </div>
    </article>
  );
}

// Icons
function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="5 12 10 17 19 7" />
    </svg>
  );
}

function BallotIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </svg>
  );
}

function PlanIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 11l3 3 8-8" />
      <path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9" />
    </svg>
  );
}

function ResultsIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="8" y1="6" x2="21" y2="6" />
      <line x1="8" y1="12" x2="21" y2="12" />
      <line x1="8" y1="18" x2="21" y2="18" />
      <line x1="3" y1="6" x2="3.01" y2="6" />
      <line x1="3" y1="12" x2="3.01" y2="12" />
      <line x1="3" y1="18" x2="3.01" y2="18" />
    </svg>
  );
}

function MapPinIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

function ChevronLeftIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}
