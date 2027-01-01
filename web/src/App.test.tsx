import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { charlotteLocation } from './test/fixtures';
import { ballotKey } from './utils/storage';

const KEY = ballotKey(charlotteLocation);

vi.mock('./utils/lookup', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./utils/lookup')>();
  return {
    ...actual,
    lookupFromAddress: vi.fn(),
    lookupFromGeolocation: vi.fn(),
    suggestAddresses: vi.fn(async () => []),
  };
});

describe('App', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('starts on address entry when this device has no saved location', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Your ballot has more on it than you think.' })).toBeInTheDocument();
    expect(localStorage.getItem('votr_data')).toBeTruthy();
  });

  it('restores a saved location and persists a candidate pick on this device', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      'votr_data',
      JSON.stringify({
        location: charlotteLocation,
        candidatePicks: [],
        measurePicks: [],
        issues: [],
        lastUpdated: 1,
      })
    );
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Your ballot map' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'List of every race' }));

    await user.click(screen.getByRole('button', { name: /^U\.S\. House NC-14 / }));
    await user.click(screen.getByText('Tim Moore'));
    await user.click(screen.getByRole('button', { name: /Likely voting for/ }));
    await user.click(screen.getByRole('button', { name: 'Go back to U.S. House NC-14' }));
    expect(screen.getByText('✓')).toBeInTheDocument();

    const stored = JSON.parse(localStorage.getItem('votr_data')!);
    expect(stored.location.address).toBe(charlotteLocation.address);
    expect(stored.ballots[KEY].candidatePicks[0].leaning).toBe('likely');
    expect(stored.ballots[KEY].candidatePicks[0].candidateId).toContain('moore');

    await user.click(screen.getByText('Tim Moore'));
    await user.click(screen.getByRole('button', { name: /Likely voting for/ }));
    await user.click(screen.getByRole('button', { name: 'Go back to U.S. House NC-14' }));
    expect(screen.queryByText('✓')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Your ballot' }));
    await user.click(screen.getByRole('button', { name: /^Photo ID amendment / }));
    await user.click(screen.getAllByRole('button', { name: 'For' })[0]);
    await user.click(screen.getByRole('button', { name: 'Your ballot' }));
    expect(JSON.parse(localStorage.getItem('votr_data')!).ballots[KEY].measurePicks[0].leaning).toBe('for');

    await user.click(screen.getByRole('button', { name: /100 N TRYON ST/ }));
    expect(screen.getByRole('heading', { name: 'Your ballot has more on it than you think.' })).toBeInTheDocument();
  });

  it('clears on-device data from settings', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      'votr_data',
      JSON.stringify({
        location: charlotteLocation,
        candidatePicks: [{ candidateId: 'x', leaning: 'likely', timestamp: 1 }],
        measurePicks: [],
        issues: [],
        lastUpdated: 1,
      })
    );
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: 'Clear my picks' }));
    await user.click(screen.getByRole('button', { name: 'Yes, clear everything' }));
    expect(screen.getByRole('heading', { name: 'Your ballot has more on it than you think.' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('votr_data')!).location).toBeNull();
  });

  it('asks what matters before the ballot, then sorts races by those issues', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      'votr_data',
      JSON.stringify({ location: charlotteLocation, candidatePicks: [], measurePicks: [], lastUpdated: 1 })
    );
    render(<App />);
    expect(screen.getByRole('heading', { name: 'What matters to you this election?' })).toBeInTheDocument();

    // Keep the first issue (Housing costs), skip the rest.
    await user.click(screen.getByRole('button', { name: /^Matters to me/ }));
    let skips = screen.queryAllByRole('button', { name: /^Not right now/ });
    while (skips.length) {
      await user.click(skips[0]);
      skips = screen.queryAllByRole('button', { name: /^Not right now/ });
    }
    expect(screen.getByRole('heading', { name: 'Your map is ready' })).toHaveFocus();
    expect(screen.getByRole('heading', { name: /stops? touch(es)? your issues/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hit the road' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Your ballot map' })).toHaveFocus();
    expect(screen.getByRole('button', { name: /^City bonds .*Touches your issues: Housing costs/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'List of every race' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Your ballot' })).toHaveFocus();

    expect(screen.getByRole('heading', { name: 'Start with what matters to you' })).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Your issues' });
    expect(list).toHaveTextContent('Housing costs');
    await user.click(screen.getByRole('button', { name: /^Go through the \d+ that touch these$/ }));
    expect(screen.getByText(/^Your issues · 1 of \d+$/)).toBeInTheDocument();
    let next = screen.queryByRole('button', { name: /^Next: / });
    while (next && !/housing bonds/.test(next.textContent ?? '')) {
      await user.click(next);
      next = screen.queryByRole('button', { name: /^Next: / });
    }
    await user.click(next!);
    expect(screen.getByRole('heading', { level: 1, name: 'Charlotte housing bonds' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Your ballot' }));
    expect(JSON.parse(localStorage.getItem('votr_data')!).issues).toEqual(['housing']);

    await user.click(screen.getByRole('button', { name: 'Edit my issues' }));
    await user.click(screen.getByRole('button', { name: 'Skip, just show my whole ballot' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Your ballot' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('votr_data')!).issues).toEqual(['housing']);
  });
});
