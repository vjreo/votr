import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { UserLocation, CandidatePick, MeasurePick } from '../App';
import {
  ELECTION,
  DEADLINES,
  measuresForLocation,
  NC_VOTER_SEARCH_URL,
  OFFICIAL_SOURCES,
  DATA_PROVENANCE,
  dateParts,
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
import { LANG, setLang, t } from '../i18n';
import { deadlineName, electionName } from '../i18n/content';
import { CHANGELOG, correctionUrl, formatChangelogDate } from '../data/trust';
import { go, LIST_SCREEN, routeParts, up, useRoute } from '../utils/route';
import MissingContests from './MissingContests';
import { groupIntoStops, issuesAtStop, stopIdFor, stopState, type Visit } from '../data/stops';
import BallotMap, { mapStopId, REGION_NAME, type MapStop } from './BallotMap';
import StopScreen, { StopEarned } from './StopScreen';
import FinishScreen from './FinishScreen';
import { countyName } from '../utils/place';
import { COUNTING_ON } from '../pwa/pageCount';

interface Props {
  location: UserLocation;
  candidatePicks: CandidatePick[];
  measurePicks: MeasurePick[];
  /** Issue ids the voter kept; [] if they skipped. */
  issues?: string[];
  /** Map stops the voter finished on this ballot. */
  visits?: Record<string, Visit>;
  onVisit?: (stopId: string, visit: Visit) => void;
  onEditIssues?: () => void;
  onChangeAddress: () => void;
  onCandidatePick: (candidateId: string, leaning: CandidatePick['leaning'] | null) => void;
  onMeasurePick: (measureId: string, leaning: MeasurePick['leaning'] | null) => void;
  onClearAll: () => void;
  /** Focus the heading on arrival, when the voter came from another step. */
  takeFocus?: boolean;
}

const LEVEL_CONFIG: Record<string, { label: string; short: string; order: number }> = {
  federal: { label: t('levelFederal'), short: t('levelFederalShort'), order: 1 },
  state: { label: t('levelCourts'), short: t('levelCourtsShort'), order: 2 },
  state_legislature: { label: t('levelState'), short: t('levelStateShort'), order: 3 },
  local: { label: t('levelLocal'), short: t('levelLocalShort'), order: 4 },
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
  visits = {},
  onVisit,
  onEditIssues,
  onChangeAddress,
  onCandidatePick,
  onMeasurePick,
  onClearAll,
  takeFocus = false,
}: Props) {
  const { screen, queued, from } = useRoute();
  const returnFocusId = useRef<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const focusedScreen = useRef<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [screen]);

  useLayoutEffect(() => {
    const first = focusedScreen.current === null;
    if (focusedScreen.current === screen) return;
    focusedScreen.current = screen;
    // The map, a stop, and the list. Every other screen focuses its own heading.
    if (!titleRef.current) return;
    const id = returnFocusId.current;
    // The button to return to may be on a screen further back.
    if (!id || !document.getElementById(id)) {
      if (!first || takeFocus) titleRef.current.focus({ preventScroll: true });
      return;
    }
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
  }, [screen, takeFocus]);

  const candidates = getCandidatesForLocation(location);
  const contestGroups = groupCandidates(candidates);
  const { statewide: statewideMeasures, local: bonds } = measuresForLocation(location);
  const nextDeadline = getNextCriticalDeadline();
  const passedNote = electionPassedNote();

  const getCandidatePick = (id: string) => candidatePicks.find(p => p.candidateId === id);
  const getMeasurePick = (id: string) => measurePicks.find(p => p.measureId === id);
  const hasAnyPicks = candidatePicks.length > 0 || measurePicks.length > 0 || Object.keys(visits).length > 0;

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
      label: t('statewideQuestions'),
      short: t('questionsShort'),
      total: statewideMeasures.length,
      reviewed: statewideMeasures.filter((m) => measureStatus(getMeasurePick(m.id)) === 'saved').length,
    },
    ...(bonds.length > 0
      ? [{
          id: 'section-bonds',
          label: t('charlotteBonds'),
          short: t('bondsShort'),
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
        meta: contest.candidates.length === 1 ? t('oneRunning') : t('manyRunning', { n: contest.candidates.length }),
        status: statusOf(contest),
        contest,
      }))
    ),
    ...statewideMeasures.map((measure) => ({
      key: measureKey(measure.id),
      section: 'section-questions',
      label: MEASURE_SHORT_NAMES[measure.id] ?? measure.shortTitle,
      meta: t('forOrAgainst'),
      status: measureStatus(getMeasurePick(measure.id)),
      measure,
    })),
    ...bonds.map((measure) => ({
      key: measureKey(measure.id),
      section: 'section-bonds',
      label: MEASURE_SHORT_NAMES[measure.id] ?? measure.shortTitle,
      meta: measure.principal ? formatMoney(measure.principal) : t('yesOrNo'),
      status: measureStatus(getMeasurePick(measure.id)),
      measure,
      isBond: true,
    })),
  ];
  const sortedKeys = sortedByIssue.map((item) =>
    item.kind === 'office' ? raceKey(item.key) : measureKey(item.key)
  );

  // The same races and questions as stops on the map.
  const stops: MapStop[] = groupIntoStops(items, (i) =>
    stopIdFor(i.contest ? { office: i.contest.office } : { measureType: i.measure!.type }),
  ).map((stop) => ({
    ...stop,
    state: stopState(visits[stop.id], stop.items.filter((i) => i.status === 'saved').length, stop.items.length),
    meta:
      stop.items.length === 1
        ? stop.items[0].meta
        : t(stop.id === 'city-bonds' ? 'manyBonds' : stop.officeId ? 'manyRaces' : 'manyQuestions', { n: stop.items.length }),
    touches: issuesAtStop(stop, stop.items.flatMap((i) => (i.measure ? [i.measure.id] : [])), issues),
  }));
  const itemsAt = (stop: MapStop) => stop.items as BallotItem[];

  // Which screen the URL names. A race or stop that is not on this ballot falls back to the list or the map.
  const parts = routeParts(screen);
  const area = parts[0];
  const view: View = VIEWS.find((v) => v === area) ?? 'ballot';
  const stop = area === 'stop' ? stops.find((s) => s.id === parts[1]) : undefined;
  const stopScreen = stop ? `#/stop/${stop.id}` : '';
  const inStop = !!stop && parts[2] === 'race';
  const slug = inStop ? parts[3] : area === 'race' ? parts[1] : undefined;
  const current = slug ? (stop ? itemsAt(stop) : items).find((i) => rowId(i.key) === `row-${slug}`) : undefined;
  // A stop with a single race shows its candidates right there.
  const only = stop && !inStop && stop.items.length === 1 ? itemsAt(stop)[0].contest : undefined;
  const contest = current?.contest ?? only;
  const rest = parts.slice(inStop ? 4 : 2);
  const comparing = !!contest && rest[0] === 'compare' && canCompare(contest.candidates);
  const candidateId = rest[rest.length - 2] === 'candidate' ? rest[rest.length - 1] : null;
  const selectedCandidate = contest?.candidates.find((c) => c.id === candidateId);

  const raceScreen = current ? itemScreen(current.key, stopScreen) : stopScreen;
  const candidateParent = comparing ? `${raceScreen}/compare` : raceScreen;
  /** Where Back leads from a side screen: the list or the map, whichever opened it. */
  const home = from === LIST_SCREEN ? LIST_SCREEN : '';
  const openItem = (key: string, inQueue = false, within = '') => {
    returnFocusId.current = rowId(key);
    go(itemScreen(key, within), { queued: inQueue });
  };
  const openStop = (id: string, replace = false) => {
    returnFocusId.current = mapStopId(id);
    go(`#/stop/${id}`, { replace });
  };
  const openCandidate = (candidate: Candidate) => {
    if (only) returnFocusId.current = `candidate-${candidate.id}`;
    go(`${candidateParent}/candidate/${encodeURIComponent(candidate.id)}`, { queued });
  };

  if (selectedCandidate) {
    return (
      <CandidateDetail
        candidate={selectedCandidate}
        pick={getCandidatePick(selectedCandidate.id)}
        location={location}
        onBack={() => up(candidateParent)}
        onPick={(leaning) => onCandidatePick(selectedCandidate.id, leaning)}
        backTo={comparing ? t('comparisonOf', { office: contest!.office }) : contest!.office}
      />
    );
  }

  if (comparing) {
    return (
      <CompareView
        office={contest.office}
        candidates={contest.candidates}
        picks={candidatePicks}
        onBack={() => up(raceScreen)}
        onOpenCandidate={openCandidate}
      />
    );
  }

  if (view === 'results') {
    return <ResultsView location={location} onBack={() => up(home)} />;
  }

  const nav = (
    <BottomNav
      view={view}
      onSelect={(next) => {
        returnFocusId.current = next === 'ballot' ? null : `nav-${next}`;
        if (next === 'ballot') {
          if (screen) up('');
        }
        else if (next !== view) go(`#/${next}`);
      }}
    />
  );

  if (current) {
    const inQueue = queued && sortedKeys.includes(current.key);
    const order = inQueue ? sortedKeys : (stop ? itemsAt(stop) : items).map((i) => i.key);
    const at = order.indexOf(current.key);
    const nextKey = at >= 0 && at < order.length - 1 ? order[at + 1] : null;
    const prevKey = at > 0 ? order[at - 1] : null;
    const close = () => {
      returnFocusId.current = rowId(current.key);
      up(stop ? stopScreen : LIST_SCREEN);
    };
    const step = (key: string) => go(itemScreen(key, stopScreen), { replace: true, queued: inQueue });
    return (
      <div className="item with-nav">
        <header className="item__top">
          <button type="button" className="item__back" onClick={close}>
            <ChevronLeftIcon /> {stop ? stop.name : t('yourBallot')}
          </button>
          <span className="item__count">
            {inQueue ? `${t('yourIssues')} · ` : stop ? '' : `${t('ballotWord')} · `}{t('itemCount', { n: at + 1, total: order.length })}
          </span>
        </header>
        <main className="item__main" key={current.key}>
          {current.contest && (
            <RaceScreen
              contest={current.contest}
              status={current.status}
              location={location}
              getPick={getCandidatePick}
              onCompare={() => go(`${raceScreen}/compare`, { queued })}
              onOpenCandidate={openCandidate}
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
            <button type="button" className="item__step" onClick={() => step(prevKey)}>
              {t('previous')}
            </button>
          )}
          {nextKey ? (
            <button type="button" className="item__step item__step--next" onClick={() => step(nextKey)}>
              {t('nextLabel')} <span lang={current.contest && 'en'}>{items.find((i) => i.key === nextKey)?.label}</span>
            </button>
          ) : (
            <button type="button" className="item__step item__step--next" onClick={close}>
              {stop ? t('backTo', { office: stop.name }) : t('backToYourBallot')}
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
        <DatesView onBack={() => up(home)} />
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
          onBack={() => up(home)}
          onClearAll={onClearAll}
          hasAnyPicks={hasAnyPicks}
        />
        {nav}
      </div>
    );
  }

  const openResults = (from: string) => {
    returnFocusId.current = from;
    go('#/results');
  };

  const visited = stops.filter((s) => s.state !== 'open').length;
  const nextStop = stops.find((s) => s.state === 'open' && s !== stop);

  if (stop && parts[2] === 'done' && stop.state !== 'open') {
    return (
      <StopEarned
        key={stop.id}
        stop={stop}
        n={stops.indexOf(stop) + 1}
        left={stops.length - visited}
        headingRef={titleRef}
        nextName={nextStop?.name ?? null}
        onNext={() => (nextStop ? openStop(nextStop.id, true) : go('#/finish', { replace: true }))}
        onMap={() => {
          returnFocusId.current = mapStopId(nextStop?.id ?? 'polls');
          up('');
        }}
      />
    );
  }

  if (stop) {
    return (
      <div className="with-nav">
        <StopScreen
          key={stop.id}
          stop={stop}
          title={only?.office ?? stop.name}
          titleLang={only && 'en'}
          place={t(REGION_NAME[stop.region])}
          headingRef={titleRef}
          allDecided={itemsAt(stop).every((i) => i.status === 'saved')}
          onBack={() => {
            returnFocusId.current = mapStopId(stop.id);
            up('');
          }}
          onFinish={(visit) => {
            onVisit?.(stop.id, visit);
            returnFocusId.current = null;
            go(`${stopScreen}/done`, { replace: true });
          }}
          about={
            stop.officeId ? (
              <RaceContext office={itemsAt(stop)[0].contest!.office} location={location} />
            ) : (
              <p className="visit__intro">{t(stop.id === 'city-bonds' ? 'bondsIntro' : 'questionsIntro')}</p>
            )
          }
        >
          {only ? (
            <>
              <h2>{t('whosRunning')}</h2>
              {canCompare(only.candidates) && (
                <button type="button" className="ballot__compare" onClick={() => go(`${stopScreen}/compare`)}>
                  {t('compareSideBySide')}
                  <span className="visually-hidden">{t('compareFor', { office: only.office })}</span>
                  <ChevronRightIcon />
                </button>
              )}
              <p className="item__hint">{t('tapToMark')}</p>
              <div className="visit__people">
                <CandidateRows candidates={only.candidates} getPick={getCandidatePick} onOpen={openCandidate} />
              </div>
            </>
          ) : (
            <>
              <h2>{t('atThisStop')}</h2>
              <ItemRows items={itemsAt(stop)} onOpen={(key) => openItem(key, false, stopScreen)} />
            </>
          )}
        </StopScreen>
        {nav}
      </div>
    );
  }

  if (area === 'finish') {
    return (
      <div className="with-nav">
        <FinishScreen
          stops={stops}
          countyName={countyName(location)}
          headingRef={titleRef}
          onBack={() => {
            returnFocusId.current = mapStopId('polls');
            up('');
          }}
          onOpen={(id) => openStop(id)}
          onPlan={() => go('#/plan')}
        />
        {nav}
      </div>
    );
  }

  if (area !== 'list' && area !== 'race') {
    return (
      <div className="with-nav">
        <BallotMap
          stops={stops}
          titleRef={titleRef}
          subtitle={`${t('countyLabel', { county: countyName(location) })} · ${formatDate(ELECTION.date)}`}
          onOpen={(id) => openStop(id)}
          onList={() => {
            returnFocusId.current = null;
            go(LIST_SCREEN);
          }}
          onFinish={() => {
            returnFocusId.current = mapStopId('polls');
            go('#/finish');
          }}
        >
          <button type="button" className="map__place" onClick={onChangeAddress}>
            <MapPinIcon />
            <span>{location.address}</span>
            <span>{t('change')}</span>
          </button>
          {nextDeadline && (
            <p className="map__note">
              <strong>{deadlineName(nextDeadline.name)}</strong>{' '}
              {formatShortDate(nextDeadline.date)} · {formatDaysLeft(getDaysUntil(nextDeadline.date))}
            </p>
          )}
          {!nextDeadline && passedNote && (
            <div className="map__note">
              <p role="status">{passedNote}</p>
              <button id="see-results" type="button" onClick={() => openResults('see-results')}>{t('seeResults')}</button>
            </div>
          )}
          <MissingContests location={location} className="map__note" />
        </BallotMap>
        {nav}
      </div>
    );
  }

  return (
    <div className="ballot with-nav">
      <header className="ballot__header">
        <button type="button" className="ballot__to-map" onClick={() => up('')}>
          <ChevronLeftIcon /> {t('backToMap')}
        </button>
        <a href="#ballot-main" className="skip-link">{t('skipToBallot')}</a>
        <div className="ballot__header-top">
          <h1 ref={titleRef} tabIndex={-1} className="ballot__title">{t('yourBallot')}</h1>
          <div className="ballot__header-actions">
            <button
              id="open-results"
              className="ballot__results-link"
              onClick={() => openResults('open-results')}
              aria-label={t('officialResults')}
            >
              <ResultsIcon />
              {t('resultsShort')}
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
            <span className="ballot__location-change">{t('change')}</span>
          </span>
        </button>

        <DistrictChips location={location} />

        {nextDeadline && (
          <div className="ballot__deadline">
            <ClockIcon />
            <div className="ballot__deadline-content">
              <span className="ballot__deadline-label">{deadlineName(nextDeadline.name)}</span>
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
          <>
            <p className="ballot__passed" role="status">{passedNote}</p>
            <button
              id="see-results"
              type="button"
              className="btn btn--primary ballot__results-btn"
              onClick={() => openResults('see-results')}
            >
              {t('seeResults')}
            </button>
          </>
        )}

        <div className="ballot__progress">
          <div className="ballot__progress-row">
            <span className="ballot__progress-count">
              {t('decidedCount', { n: totalReviewed, total: totalContests })}
            </span>
            <span className="ballot__progress-private">
              <LockIcon />
              {t('savedOnDevice')}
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

      <nav className="ballot__tabs" aria-label={t('ballotSections')}>
        {sections.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="ballot__tab">
            {s.short}
          </a>
        ))}
      </nav>

      <main id="ballot-main" className="ballot__content">
        <section className="ballot__section">
          <div className="ballot__election-card">
            <h2 className="ballot__election-name">{electionName(ELECTION)}</h2>
            <p className="ballot__election-date">{formatDate(ELECTION.date)}</p>
          </div>
        </section>

        <MissingContests location={location} className="ballot__section" />

        <section className="ballot__section matters" aria-labelledby="matters-title">
          <div className="matters__head">
            <h2 id="matters-title" className="matters__title">
              {keptIssues.length ? t('startWithMatters') : t('wantShortcut')}
            </h2>
            {onEditIssues && keptIssues.length > 0 && (
              <button type="button" className="matters__edit" onClick={onEditIssues}>
                <span aria-hidden="true">{t('edit')}</span><span className="visually-hidden">{t('editMyIssues')}</span>
              </button>
            )}
          </div>
          {keptIssues.length === 0 ? (
            <div className="matters__empty">
              <p>{t('pickIssuesHelp')}</p>
              {onEditIssues && (
                <button type="button" className="matters__start" onClick={onEditIssues}>
                  {t('pickMyIssues')}
                </button>
              )}
            </div>
          ) : (
            <>
              <ul className="matters__chips" aria-label={t('yourIssues')}>
                {keptIssues.map((issue) => (
                  <li key={issue.id} className="matters__chip">{issue.name}</li>
                ))}
              </ul>
              {sortedKeys.length > 0 && (
                <button
                  type="button"
                  className="matters__go"
                  onClick={() => openItem(sortedKeys[0], true)}
                >
                  {t('goThrough', { n: sortedKeys.length })}
                </button>
              )}
              {sortedByIssue.length === 0 && (
                <p className="matters__none">{t('noIssueRaces')}</p>
              )}
              <p className="matters__note">
                {t('issuesMethod')}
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
              <ItemRows items={rows} onOpen={(key) => openItem(key)} />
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
              {t('confirmWithState')}
            </a>
          </p>
        </section>

        <section className="ballot__section">
          <details className="ballot__sources">
            <summary>{t('sources')}</summary>
            <p>
              {t('ballotDataColon', { sources: DATA_PROVENANCE.sources.join('; ') })}{' '}
              {t('lastVerified', { date: DATA_PROVENANCE.lastVerifiedLabel })}
            </p>
            <p><span lang="en">{DISTRICTS_ATTRIBUTION.summary}</span> {t('lastChecked', { date: DISTRICTS_ATTRIBUTION.lastCheckedLabel })}</p>
            <p className="ballot__data-links">
              <a href={OFFICIAL_SOURCES.ncVoterSearch} target="_blank" rel="noopener noreferrer">
                {t('ncsbeVoterSearch')}
              </a>
              <a href={OFFICIAL_SOURCES.meckBoe} target="_blank" rel="noopener noreferrer">
                {t('meckBoe')}
              </a>
            </p>
          </details>
        </section>

        <div className="ballot__share">
          <ShareVotr />
        </div>

        <footer className="ballot__footer">
          <p>{t('neverTellYou')}</p>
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

/** A race opens on its own, or inside its map stop. */
const itemScreen = (key: string, within = '') => `${within || '#'}/race/${rowId(key).slice(4)}`;

function ItemRows({ items, onOpen }: { items: BallotItem[]; onOpen: (key: string) => void }) {
  return (
    <ul className="rows">
      {items.map((item) => (
        <li key={item.key}>
          <button type="button" id={rowId(item.key)} className="row" onClick={() => onOpen(item.key)}>
            <span className={`row__dot row__dot--${item.status}`} aria-hidden="true">
              {item.status === 'saved' && <CheckIcon />}
            </span>
            <span className="row__text">
              <span className="row__name" lang={item.contest && 'en'}>{item.label}</span>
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
  );
}

/** Everyone in a race, in the same layout and A–Z by last name. */
function CandidateRows({
  candidates,
  getPick,
  onOpen,
}: {
  candidates: Candidate[];
  getPick: (id: string) => CandidatePick | undefined;
  onOpen: (candidate: Candidate) => void;
}) {
  return (
    <div className="ballot__candidates">
      {candidates.map((candidate) => {
        const pick = getPick(candidate.id);
        return (
          <button
            key={candidate.id}
            id={`candidate-${candidate.id}`}
            className={`ballot__candidate ${pick ? 'ballot__candidate--picked' : ''}`}
            onClick={() => onOpen(candidate)}
          >
            <div className="ballot__candidate-info">
              <span className="ballot__candidate-name">{candidate.name}</span>
              <span className="ballot__candidate-party" lang="en">{candidate.party}</span>
              {pick && <span className="visually-hidden">{t('markedAs', { leaning: pick.leaning })}</span>}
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
  );
}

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
            <span lang="en"><JargonText text={contest.office} /></span>
          </h1>
          <span className={`status-pill status-pill--${status}`}>
            {status === 'saved' && <CheckIcon />}
            {STATUS_LABEL[status]}
          </span>
        </div>
        <RaceContext office={contest.office} location={location} />
        {canCompare(contest.candidates) && (
          <button type="button" className="ballot__compare" onClick={onCompare}>
            {t('compareSideBySide')}
            <span className="visually-hidden">{t('compareFor', { office: contest.office })}</span>
            <ChevronRightIcon />
          </button>
        )}
        <p className="item__hint">{t('tapToMark')}</p>
      </div>
      <CandidateRows candidates={contest.candidates} getPick={getPick} onOpen={onOpenCandidate} />
    </article>
  );
}

const VIEWS = ['ballot', 'plan', 'dates', 'settings', 'results'] as const;
type View = (typeof VIEWS)[number];

function BottomNav({ view, onSelect }: { view: View; onSelect: (view: View) => void }) {
  const items: { id: View; label: string; icon: JSX.Element }[] = [
    { id: 'ballot', label: t('navMap'), icon: <BallotIcon /> },
    { id: 'plan', label: t('navPlan'), icon: <PlanIcon /> },
    { id: 'dates', label: t('navDates'), icon: <CalendarIcon /> },
    { id: 'settings', label: t('navSettings'), icon: <SettingsIcon /> },
  ];
  return (
    <nav className="bottom-nav" aria-label={t('navMain')}>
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

  // Asking and cancelling swap the buttons, so focus follows the swap.
  const confirmRef = useRef<HTMLParagraphElement>(null);
  const clearRef = useRef<HTMLButtonElement>(null);
  const asked = useRef(false);
  useLayoutEffect(() => {
    if (showConfirm) {
      asked.current = true;
      confirmRef.current?.focus();
    } else if (asked.current) {
      clearRef.current?.focus();
    }
  }, [showConfirm]);

  return (
    <div className="settings">
      <header className="settings__header">
        <button className="settings__back" onClick={onBack} aria-label={t('goBackToBallot')}>
          <ChevronLeftIcon />
          <span>{t('backToBallot')}</span>
        </button>
        <h1 ref={headingRef} tabIndex={-1} className="settings__title">{t('settings')}</h1>
      </header>

      <main className="settings__content">
        <section className="settings__section">
          <h2 className="settings__section-title">{t('yourPrivacy')}</h2>
          <div className="settings__card">
            <div className="settings__privacy-icon">
              <LockIcon />
            </div>
            <h3 className="settings__card-title">{t('everythingStays')}</h3>
            <p className="settings__card-desc">
              {t(COUNTING_ON ? 'privacyDetailCounting' : 'privacyDetail')}
            </p>
            <p className="settings__card-desc">
              {t('shareIndependent')}
            </p>
          </div>
        </section>

        <section className="settings__section" aria-labelledby="settings-trust">
          <h2 id="settings-trust" className="settings__section-title">{t('trustTitle')}</h2>
          <div className="settings__card">
            <p className="settings__card-desc">
              {t('trustDesc', { date: DATA_PROVENANCE.lastVerifiedLabel })}
            </p>
            <a className="btn btn--secondary btn--full" href={correctionUrl()} target="_blank" rel="noopener noreferrer">
              {t('reportCorrection')}
            </a>
            <h3 className="settings__card-title settings__changes-title">{t('whatChanged')}</h3>
            <ul className="settings__changes">
              {CHANGELOG.map((e) => (
                <li key={e.date + e.text}>
                  <time dateTime={e.date}>{formatChangelogDate(e.date)}</time>
                  <span lang="en">{e.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="settings__section">
          <h2 className="settings__section-title">{t('language')}</h2>
          <div className="settings__card">
            <div className="settings__confirm-buttons" role="group" aria-label={t('language')}>
              <button
                type="button"
                lang="en"
                className={`btn ${LANG === 'en' ? 'btn--primary' : 'btn--secondary'}`}
                aria-pressed={LANG === 'en'}
                onClick={() => LANG !== 'en' && setLang('en')}
              >
                English
              </button>
              <button
                type="button"
                lang="es"
                className={`btn ${LANG === 'es' ? 'btn--primary' : 'btn--secondary'}`}
                aria-pressed={LANG === 'es'}
                onClick={() => LANG !== 'es' && setLang('es')}
              >
                Español
              </button>
            </div>
            {LANG === 'es' && <p className="settings__card-desc">{t('contentInEnglish')}</p>}
          </div>
        </section>

        <section className="settings__section">
          <h2 className="settings__section-title">{t('yourData')}</h2>
          {hasAnyPicks ? (
            <div className="settings__card">
              {!showConfirm ? (
                <>
                  <p className="settings__card-desc">
                    {t('startFresh')}
                  </p>
                  <button
                    ref={clearRef}
                    className="btn btn--secondary btn--full"
                    onClick={() => setShowConfirm(true)}
                  >
                    {t('clearMyPicks')}
                  </button>
                </>
              ) : (
                <>
                  <p ref={confirmRef} tabIndex={-1} className="settings__card-desc settings__card-desc--warning">
                    {t('areYouSure')}
                  </p>
                  <div className="settings__confirm-buttons">
                    <button
                      className="btn btn--secondary"
                      onClick={() => setShowConfirm(false)}
                    >
                      {t('cancel')}
                    </button>
                    <button
                      className="btn btn--danger"
                      onClick={onClearAll}
                    >
                      {t('yesClear')}
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="settings__card">
              <p className="settings__card-desc">
                {t('noPicksYet')}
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
        <button className="dates__back" onClick={onBack} aria-label={t('goBackToBallot')}>
          <ChevronLeftIcon />
          <span>{t('backToBallot')}</span>
        </button>
        <h1 ref={headingRef} tabIndex={-1} className="dates__title">{t('keyDates')}</h1>
        <p className="dates__subtitle">{t('fromNcsbe')}</p>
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
                <span className="dates__month">{dateParts(d.date).month}</span>
                <span className="dates__day">{dateParts(d.date).day}</span>
              </div>
              <div className="dates__info">
                <span className="dates__name">{deadlineName(d.name)}</span>
                {d.hours && <span className="dates__hours">{d.hours}</span>}
                {!isPast && (
                  <span className={`dates__countdown ${isSoon ? 'dates__countdown--soon' : ''}`}>
                    {formatDaysShort(days)}
                  </span>
                )}
                {isPast && <span className="dates__countdown">{t('passed')}</span>}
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
  const yesLabel = isBond ? t('yesVote') : t('forVote');
  const noLabel = isBond ? t('noVote') : t('againstVote');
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
            <p className="measure__title measure__title--sub" lang="en">{measure.shortTitle}</p>
          </div>
        ) : (
          <h4 id={titleId} className="measure__title" lang="en">{measure.shortTitle}</h4>
        )}
        {showAmount && measure.principal && (
          <span className="measure__amount">{formatMoney(measure.principal)}</span>
        )}
      </div>
      <p className="measure__title-source">
        {t('titleAsPrinted')}{' '}
        <a lang="en" href={MECKLENBURG_SAMPLE_BALLOT.url} target="_blank" rel="noopener noreferrer">
          {MECKLENBURG_SAMPLE_BALLOT.title}
        </a>
        .
      </p>

      <p className="measure__lead" lang="en">{civic?.oneLiner || measure.ballotQuestion}</p>

      {civic && (civic.yesMeans || civic.noMeans) && (
        <dl className="measure__effects">
          {civic.yesMeans && (
            <div>
              <dt>{yesLabel}</dt>
              <dd lang="en">{civic.yesMeans}</dd>
            </div>
          )}
          {civic.noMeans && (
            <div>
              <dt>{noLabel}</dt>
              <dd lang="en">{civic.noMeans}</dd>
            </div>
          )}
        </dl>
      )}

      {cases && (
        <div className="measure__cases">
          {cases.draft && <p className="measure__draft">{t('draftForReview')}</p>}
          <h5 className="measure__kicker">{t('eachSidesCase')}</h5>
          <section className="measure__case">
            <h5 className="measure__case-label">{t('caseFor')}</h5>
            {cases.for.map((claim) => (
              <p key={claim.text} className="measure__claim" lang="en">
                {claim.text}{' '}
                <a href={claim.source.url} target="_blank" rel="noopener noreferrer">
                  {claim.source.title}
                </a>
              </p>
            ))}
          </section>
          <section className="measure__case">
            <h5 className="measure__case-label">{t('caseAgainst')}</h5>
            {cases.against.map((claim) => (
              <p key={claim.text} className="measure__claim" lang="en">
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
          <h5 className="measure__kicker">{t('easyToMiss')}</h5>
          <ul className="measure__impact" lang="en">
            {civic.localImpact.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </>
      )}

      {!civic && measure.explanation && (
        <p className="measure__explanation" lang="en">{measure.explanation}</p>
      )}

      {measure.estimatedTaxImpact && (
        <p className="measure__tax">{t('estimatedTax')} <span lang="en">{measure.estimatedTaxImpact}</span></p>
      )}

      {civic?.projectListUrl && (
        <p className="measure__source-line">
          <a href={civic.projectListUrl} target="_blank" rel="noopener noreferrer">
            {t('cityProjectList')}
          </a>
        </p>
      )}

      {civic && (
        <p className="measure__source-line">
          <a lang="en" href={civic.source.url} target="_blank" rel="noopener noreferrer">
            {civic.source.title}
          </a>
          <span className="measure__checked">{t('checkedOn', { date: civic.lastChecked })}</span>
        </p>
      )}

      <details className="measure__official">
        <summary>{t('officialWording')}</summary>
        <p lang="en">{measure.ballotQuestion}</p>
      </details>
      <p className="measure__correction">
        <a href={correctionUrl(measure.shortTitle)} target="_blank" rel="noopener noreferrer">
          {t('reportCorrectionLink')}
        </a>
      </p>

      <div className="measure__picks">
        <span className="measure__picks-label" id={`${titleId}-lean`}>{t('leaning')}</span>
        <div className="measure__pick-buttons" role="group" aria-labelledby={`${titleId}-lean`}>
          {(['for', 'against'] as const).map((option) => {
            const isSelected = pick?.leaning === option;
            const label = isBond
              ? (option === 'for' ? t('yes') : t('no'))
              : (option === 'for' ? t('for') : t('against'));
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
            {t('notSureShort')}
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
