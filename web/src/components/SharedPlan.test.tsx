import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { charlotteLocation } from '../test/fixtures';
import { encodePlan } from '../utils/sharePlan';
import { ballotKey, loadData } from '../utils/storage';

const picks = {
  candidatePicks: [],
  measurePicks: [{ measureId: 'nc-amend-photo-id-2026', leaning: 'against' as const, timestamp: 1 }],
};

describe('opening a shared plan link', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/votr/' + encodePlan(charlotteLocation, picks));
  });
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('asks first, then loads the picks without the street address', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByText('Someone shared a voting plan with you')).toBeInTheDocument();
    expect(loadData().ballots).toEqual({});
    await user.click(screen.getByRole('button', { name: 'Load this plan' }));
    const data = loadData();
    expect(data.location?.address).toBe('Charlotte');
    expect(data.location?.zip).toBeUndefined();
    expect(data.ballots[ballotKey(charlotteLocation)].measurePicks[0].leaning).toBe('against');
    expect(window.location.hash).toBe('');
    expect(screen.queryByText('Someone shared a voting plan with you')).not.toBeInTheDocument();
  });

  it('does nothing when the voter says no', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'No thanks' }));
    expect(loadData().ballots).toEqual({});
    expect(window.location.hash).toBe('');
  });
});
