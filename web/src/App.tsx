import { useState, useEffect, useCallback, useRef } from 'react';
import YourBallot from './components/YourBallot';
import AddressEntry from './components/AddressEntry';
import IssueSwipe from './components/IssueSwipe';
import SharedPlanBanner from './components/SharedPlanBanner';
import { go, LIST_SCREEN, up, useRoute } from './utils/route';
import type { Visit } from './data/stops';
import { decodePlan, type SharedPlan } from './utils/sharePlan';
import {
  loadData,
  saveData,
  clearAllData,
  ballotKey,
  picksFor,
  type BallotPicks,
  type UserLocation,
  type CandidatePick,
  type MeasurePick,
  type Visits,
} from './utils/storage';

export type { UserLocation, CandidatePick, MeasurePick };

export interface AppState {
  location: UserLocation | null;
  /** Picks per county and election. The ballot on screen reads the one for `location`. */
  ballots: Record<string, BallotPicks>;
  /** Finished map stops per county and election. */
  visits: Record<string, Visits>;
  /** Null until the voter has been through the issue cards. */
  issues: string[] | null;
}

export default function App() {
  const [state, setState] = useState<AppState>(() => {
    const stored = loadData();
    return {
      location: stored.location,
      ballots: stored.ballots,
      visits: stored.visits,
      issues: stored.issues,
    };
  });

  // Persist to localStorage whenever state changes
  useEffect(() => {
    saveData(state);
  }, [state]);

  const setLocation = useCallback((location: UserLocation | null) => {
    setState(s => ({ ...s, location }));
    go('', { replace: true });
  }, []);

  /** Change the picks for the ballot at the current location only. */
  const updatePicks = useCallback((change: (picks: BallotPicks) => BallotPicks) => {
    setState(s => {
      if (!s.location) return s;
      return { ...s, ballots: { ...s.ballots, [ballotKey(s.location)]: change(picksFor(s.ballots, s.location)) } };
    });
  }, []);

  const setCandidatePick = useCallback((candidateId: string, leaning: CandidatePick['leaning'] | null) => {
    updatePicks(p => {
      const filtered = p.candidatePicks.filter(x => x.candidateId !== candidateId);
      return {
        ...p,
        candidatePicks: leaning === null ? filtered : [...filtered, { candidateId, leaning, timestamp: Date.now() }],
      };
    });
  }, [updatePicks]);

  const setMeasurePick = useCallback((measureId: string, leaning: MeasurePick['leaning'] | null) => {
    updatePicks(p => {
      const filtered = p.measurePicks.filter(x => x.measureId !== measureId);
      return {
        ...p,
        measurePicks: leaning === null ? filtered : [...filtered, { measureId, leaning, timestamp: Date.now() }],
      };
    });
  }, [updatePicks]);

  const visitStop = useCallback((stopId: string, visit: Visit) => {
    setState(s => {
      if (!s.location) return s;
      const key = ballotKey(s.location);
      return { ...s, visits: { ...s.visits, [key]: { ...s.visits[key], [stopId]: visit } } };
    });
  }, []);

  const { screen, from } = useRoute();
  const editingIssues = screen === '#/issues';

  // A #plan= link someone shared. It loads only if the voter says so.
  const [sharedPlan, setSharedPlan] = useState<SharedPlan | null>(() =>
    typeof window === 'undefined' ? null : decodePlan(window.location.hash),
  );
  const closeSharedPlan = useCallback(() => {
    setSharedPlan(null);
    if (window.location.hash.startsWith('#plan=')) {
      go('', { replace: true });
    }
  }, []);
  const loadSharedPlan = useCallback(() => {
    if (!sharedPlan) return;
    setState(s => {
      // Keep the voter's own address when it is the same ballot.
      const location = s.location && ballotKey(s.location) === ballotKey(sharedPlan.location) ? s.location : sharedPlan.location;
      return {
        ...s,
        location,
        issues: s.issues ?? [],
        ballots: { ...s.ballots, [ballotKey(location)]: sharedPlan.picks },
      };
    });
    closeSharedPlan();
  }, [sharedPlan, closeSharedPlan]);

  const setIssues = useCallback((issues: string[]) => {
    setState(s => ({ ...s, issues }));
    // Back to the map, or to the list when that is where they came from.
    up(from === LIST_SCREEN ? LIST_SCREEN : '');
  }, [from]);

  const clearAll = useCallback(() => {
    clearAllData();
    setState({
      location: null,
      ballots: {},
      visits: {},
      issues: null,
    });
    go('', { replace: true });
  }, []);

  const banner = sharedPlan && (
    <SharedPlanBanner
      plan={sharedPlan}
      hasOwnPicks={(() => {
        const own = picksFor(state.ballots, sharedPlan.location);
        return own.candidatePicks.length + own.measurePicks.length > 0;
      })()}
      onLoad={loadSharedPlan}
      onDismiss={closeSharedPlan}
    />
  );

  // Once the voter has moved between steps, each new step takes focus on its
  // heading. The first screen after a page load does not.
  const stage = !state.location ? 'address' : state.issues === null || editingIssues ? 'issues' : 'ballot';
  const [firstStage] = useState(stage);
  const moved = useRef(false);
  if (stage !== firstStage) moved.current = true;

  if (!state.location) {
    return <>{banner}<AddressEntry onSubmit={setLocation} takeFocus={moved.current} /></>;
  }

  if (stage === 'issues') {
    return <>{banner}<IssueSwipe location={state.location} takeFocus={moved.current} initial={state.issues} onDone={setIssues} /></>;
  }

  const picks = picksFor(state.ballots, state.location);

  return (
    <>{banner}<YourBallot
      location={state.location}
      candidatePicks={picks.candidatePicks}
      measurePicks={picks.measurePicks}
      visits={state.visits[ballotKey(state.location)]}
      onVisit={visitStop}
      issues={state.issues ?? []}
      takeFocus={moved.current}
      onEditIssues={() => go('#/issues')}
      onChangeAddress={() => setLocation(null)}
      onCandidatePick={setCandidatePick}
      onMeasurePick={setMeasurePick}
      onClearAll={clearAll}
    /></>
  );
}
