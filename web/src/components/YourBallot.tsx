import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { UserLocation, CandidatePick, MeasurePick } from '../App';
import {
  ELECTION,
  DEADLINES,
  AMENDMENTS,
  CHARLOTTE_BONDS,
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
import { explainerForMeasure, pairedArguments } from '../data/offices';
import JargonText from './Term';
import './YourBallot.css';

interface Props {
  location: UserLocation;
  candidatePicks: CandidatePick[];
  measurePicks: MeasurePick[];
  onChangeAddress: () => void;
  onCandidatePick: (candidateId: string, leaning: CandidatePick['leaning'] | null) => void;
  onMeasurePick: (measureId: string, leaning: MeasurePick['leaning'] | null) => void;
  onClearAll: () => void;
}

const LEVEL_CONFIG: Record<string, { label: string; order: number }> = {
  federal: { label: 'Federal Offices', order: 1 },
  state: { label: 'State Courts', order: 2 },
  state_legislature: { label: 'State Legislature', order: 3 },
  local: { label: 'County & Local', order: 4 },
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
  onChangeAddress,
  onCandidatePick,
  onMeasurePick,
  onClearAll,
}: Props) {
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [view, setView] = useState<'ballot' | 'dates' | 'settings' | 'results'>('ballot');
  const returnFocusId = useRef<string | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view, selectedCandidate]);

  useLayoutEffect(() => {
    if (selectedCandidate || view !== 'ballot') return;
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
  }, [view, selectedCandidate]);

  const candidates = getCandidatesForLocation(location);
  const contestGroups = groupCandidates(candidates);
  const bonds = location.isCharlotte ? CHARLOTTE_BONDS : [];
  const nextDeadline = getNextCriticalDeadline();
  const passedNote = electionPassedNote();

  const getCandidatePick = (id: string) => candidatePicks.find(p => p.candidateId === id);
  const getMeasurePick = (id: string) => measurePicks.find(p => p.measureId === id);
  const hasAnyPicks = candidatePicks.length > 0 || measurePicks.length > 0;

  if (selectedCandidate) {
    const pick = getCandidatePick(selectedCandidate.id);
    return (
      <CandidateDetail
        candidate={selectedCandidate}
        pick={pick}
        location={location}
        onBack={() => setSelectedCandidate(null)}
        onPick={(leaning) => onCandidatePick(selectedCandidate.id, leaning)}
      />
    );
  }

  if (view === 'dates') {
    return <DatesView onBack={() => setView('ballot')} />;
  }

  if (view === 'results') {
    return <ResultsView location={location} onBack={() => setView('ballot')} />;
  }

  if (view === 'settings') {
    return (
      <SettingsView
        onBack={() => setView('ballot')}
        onClearAll={onClearAll}
        hasAnyPicks={hasAnyPicks}
      />
    );
  }

  return (
    <div className="ballot">
      <header className="ballot__header">
        <a href="#ballot-main" className="skip-link">Skip to ballot</a>
        <div className="ballot__header-top">
          <h1 className="ballot__title">Your Ballot</h1>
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
            <button 
              id="open-dates"
              className="ballot__action-btn"
              onClick={() => {
                returnFocusId.current = 'open-dates';
                setView('dates');
              }}
              aria-label="View key dates"
            >
              <CalendarIcon />
            </button>
            <button 
              id="open-settings"
              className="ballot__action-btn"
              onClick={() => {
                returnFocusId.current = 'open-settings';
                setView('settings');
              }}
              aria-label="Settings"
            >
              <SettingsIcon />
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
      </header>

      <main id="ballot-main" className="ballot__content">
        <div className="ballot__privacy">
          <LockIcon />
          <span>Picks stay on this device.</span>
        </div>

        <div className="ballot__share">
          <ShareVotr />
        </div>

        <section className="ballot__section">
          <div className="ballot__election-card">
            <h2 className="ballot__election-name">{ELECTION.name}</h2>
            <p className="ballot__election-date">{formatDate(ELECTION.date)}</p>
          </div>
        </section>

        {/* Races */}
        {contestGroups.map((group) => (
          <section key={group.level} className="ballot__section" aria-labelledby={`section-${group.level}`}>
            <h3 id={`section-${group.level}`} className="ballot__section-title">{group.label}</h3>
            
            {group.contests.map((contest) => (
              <article key={contest.office} className="ballot__race" aria-label={contest.office}>
                <div className="ballot__office-block">
                  <h4 className="ballot__office">
                    <JargonText text={contest.office} />
                  </h4>
                  <RaceContext office={contest.office} location={location} />
                </div>
                <div className="ballot__candidates">
                  {contest.candidates.map((candidate) => {
                    const pick = getCandidatePick(candidate.id);
                    return (
                      <button
                        key={candidate.id}
                        id={`candidate-${candidate.id}`}
                        className={`ballot__candidate ${pick ? 'ballot__candidate--picked' : ''}`}
                        onClick={() => {
                          returnFocusId.current = `candidate-${candidate.id}`;
                          setSelectedCandidate(candidate);
                        }}
                      >
                        <div className="ballot__candidate-info">
                          <span className="ballot__candidate-name">{candidate.name}</span>
                          <span className="ballot__candidate-party">{candidate.party}</span>
                          {pick && (
                            <span className="visually-hidden">marked as {pick.leaning}</span>
                          )}
                        </div>
                        {pick && (
                          <span 
                            className={`ballot__pick-badge ballot__pick-badge--${pick.leaning}`}
                            aria-hidden="true"
                          >
                            {pick.leaning === 'likely' ? '✓' : pick.leaning === 'considering' ? '?' : '✗'}
                          </span>
                        )}
                        <ChevronRightIcon aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </article>
            ))}
          </section>
        ))}

        {/* Amendments */}
        <section className="ballot__section">
          <h3 className="ballot__section-title">Statewide Questions</h3>
          
          {AMENDMENTS.map((measure) => (
            <MeasureCard
              key={measure.id}
              measure={measure}
              pick={getMeasurePick(measure.id)}
              onPick={(leaning) => onMeasurePick(measure.id, leaning)}
            />
          ))}
        </section>

        {/* Charlotte Bonds */}
        {bonds.length > 0 && (
          <section className="ballot__section">
            <h3 className="ballot__section-title">Charlotte Bond Votes</h3>
            
            {bonds.map((measure) => (
              <MeasureCard
                key={measure.id}
                measure={measure}
                pick={getMeasurePick(measure.id)}
                onPick={(leaning) => onMeasurePick(measure.id, leaning)}
                showAmount
              />
            ))}
          </section>
        )}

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

        <footer className="ballot__footer">
          <p>Nonpartisan. We never tell you who to vote for.</p>
        </footer>
      </main>

          </div>
  );
}

function useFocusHeading() {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    ref.current?.focus();
  }, []);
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
              Your address, your picks, and how you're leaning — all stored only on this phone or computer. Nothing is sent to any server. No account, no sign-up, no tracking.
            </p>
            <p className="settings__card-desc">
              Share this link with friends — each device is completely independent.
            </p>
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
}: {
  measure: BallotMeasure;
  pick?: MeasurePick;
  onPick: (leaning: MeasurePick['leaning'] | null) => void;
  showAmount?: boolean;
}) {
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
        <h4 id={titleId} className="measure__title">{measure.shortTitle}</h4>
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
