import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { stopsForLocation } from '../data/stops';
import { ballotKey, type UserLocation } from '../utils/storage';
import { charlotteLocation, huntersvilleLocation } from '../test/fixtures';

const uptown: UserLocation = { ...charlotteLocation, superiorCourt: '26F' };
const KEY = ballotKey(uptown);

function start(extra: object = {}, location = uptown) {
  localStorage.setItem('votr_data', JSON.stringify({ location, ballots: {}, issues: [], lastUpdated: 1, ...extra }));
  return render(<App />);
}
const saved = () => JSON.parse(localStorage.getItem('votr_data')!);
const allVisited = (visit = 'done') => ({
  visits: { [KEY]: Object.fromEntries(stopsForLocation(uptown).map((s) => [s.id, visit])) },
});

describe('the ballot map', () => {
  beforeEach(() => localStorage.clear());

  it('opens on the map, with one stop per office and the list a tap away', async () => {
    const user = userEvent.setup();
    start();
    expect(screen.getByRole('heading', { level: 1, name: 'Your ballot map' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(
      expect.arrayContaining(['City', 'County', 'Courts', 'State', 'Nation']),
    );
    expect(screen.getByText('0 of 16 stops visited')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'List of every race' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Your ballot' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: 'Go back to ballot' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Your ballot' })).toBeInTheDocument();
  });

  it('leaves out the city for a voter outside Charlotte', () => {
    start({}, huntersvilleLocation);
    expect(screen.queryByRole('heading', { name: 'City' })).not.toBeInTheDocument();
  });

  it('gives an undecided voter the same badge as a decided one, and a flag to come back', async () => {
    const user = userEvent.setup();
    start();
    await user.click(screen.getByRole('button', { name: /^Soil and Water / }));
    expect(screen.getByRole('heading', { level: 1, name: /Soil and Water/ })).toHaveFocus();

    // A quick question, with a reply for any answer and no score.
    await user.click(screen.getByRole('button', { name: 'Speeding tickets' }));
    expect(screen.getByText('No. Those go to District Court.')).toHaveAttribute('role', 'status');
    await user.click(screen.getByRole('button', { name: 'Contracts for conservation programs' }));
    expect(screen.getByText(/^Yes\. It also sets/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Still undecided, flag it' }));
    expect(screen.getByRole('heading', { name: 'Badge earned' })).toHaveFocus();
    expect(screen.getByText(/15 stops left/)).toBeInTheDocument();
    expect(saved().visits[KEY]).toEqual({ 'soil-water': 'flagged' });

    await user.click(screen.getByRole('button', { name: 'Back to the map' }));
    expect(screen.getByText('1 of 16 stops visited · 1 flagged')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Soil and Water Undecided/ })).toBeInTheDocument();
  });

  it('counts a stop as done once everything there is decided, and comes back to the stop from a candidate', async () => {
    const user = userEvent.setup();
    start();
    await user.click(screen.getByRole('button', { name: /^U\.S\. House / }));
    await user.click(screen.getByText('Tim Moore'));
    await user.click(screen.getByRole('button', { name: /Likely voting for/ }));
    await user.click(screen.getByRole('button', { name: 'Go back to U.S. House NC-14' }));
    expect(screen.getByText('Tim Moore').closest('button')).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Still undecided, flag it' })).not.toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Map' })[0]);
    expect(screen.getByRole('button', { name: /^U\.S\. House Done/ })).toHaveFocus();
  });

  it('steps through the questions at a stop and returns to it', async () => {
    const user = userEvent.setup();
    start();
    await user.click(screen.getByRole('button', { name: /^State questions / }));
    await user.click(screen.getByRole('button', { name: /^Photo ID amendment / }));
    expect(screen.getByText('1 of 3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Next: / }));
    await user.click(screen.getByRole('button', { name: /^Next: / }));
    await user.click(screen.getByRole('button', { name: 'Back to State questions' }));
    expect(screen.getByRole('heading', { level: 1, name: 'State questions' })).toBeInTheDocument();
  });

  it('ends at the polls with a finished map that never shows a pick or an address', async () => {
    const user = userEvent.setup();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 20));
    start({
      ...allVisited(),
      ballots: { [KEY]: { candidatePicks: [{ candidateId: 'x', leaning: 'likely', timestamp: 1 }], measurePicks: [] } },
    });
    await user.click(screen.getByRole('button', { name: 'To the end of the road' }));
    expect(screen.getByText('End of the road')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'You’re ready for the polls' })).toHaveFocus();
    const map = screen.getByRole('figure');
    expect(map.querySelectorAll('image')).toHaveLength(35); // home, 16 stops, the polls, the guide and 16 neighbors
    expect(screen.getByText('This city runs on you.')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/TRYON|Likely/);
    await user.click(screen.getByRole('button', { name: 'Open my voting plan' }));
    expect(screen.getByRole('heading', { name: 'My voting plan' })).toBeInTheDocument();
  });

  it('says what is left when the voter looks ahead, and links the flagged stops', async () => {
    const user = userEvent.setup();
    start({ visits: { [KEY]: { sheriff: 'flagged', nope: 'done', clerk: 'bogus' } } });
    await user.click(screen.getByRole('button', { name: /^The polls/ }));
    expect(screen.getByRole('heading', { level: 1, name: '15 stops to go' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sheriff' }));
    expect(screen.getByRole('heading', { level: 1, name: /Sheriff/ })).toBeInTheDocument();
  });
});
