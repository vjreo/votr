import { useState, useEffect, useCallback } from 'react';
import YourBallot from './components/YourBallot';
import AddressEntry from './components/AddressEntry';
import IssueSwipe from './components/IssueSwipe';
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
} from './utils/storage';

export type { UserLocation, CandidatePick, MeasurePick };

export interface AppState {
  location: UserLocation | null;
  /** Picks per county and election. The ballot on screen reads the one for `location`. */
  ballots: Record<string, BallotPicks>;
  /** Null until the voter has been through the issue cards. */
  issues: string[] | null;
}

export default function App() {
  const [state, setState] = useState<AppState>(() => {
    const stored = loadData();
    return {
      location: stored.location,
      ballots: stored.ballots,
      issues: stored.issues,
    };
  });

  // Persist to localStorage whenever state changes
  useEffect(() => {
    saveData(state);
  }, [state]);

  const setLocation = useCallback((location: UserLocation | null) => {
    setState(s => ({ ...s, location }));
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

  const [editingIssues, setEditingIssues] = useState(false);

  const setIssues = useCallback((issues: string[]) => {
    setState(s => ({ ...s, issues }));
    setEditingIssues(false);
  }, []);

  const clearAll = useCallback(() => {
    clearAllData();
    setState({
      location: null,
      ballots: {},
      issues: null,
    });
  }, []);

  if (!state.location) {
    return <AddressEntry onSubmit={setLocation} />;
  }

  if (state.issues === null || editingIssues) {
    return <IssueSwipe initial={state.issues} onDone={setIssues} />;
  }

  const picks = picksFor(state.ballots, state.location);

  return (
    <YourBallot
      location={state.location}
      candidatePicks={picks.candidatePicks}
      measurePicks={picks.measurePicks}
      issues={state.issues}
      onEditIssues={() => setEditingIssues(true)}
      onChangeAddress={() => setLocation(null)}
      onCandidatePick={setCandidatePick}
      onMeasurePick={setMeasurePick}
      onClearAll={clearAll}
    />
  );
}
