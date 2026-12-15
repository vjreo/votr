import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { US_SENATE, sortCandidatesAlphabetically, type Candidate } from '../data/ballot';
import CompareView, { canCompare, issuesFor } from './CompareView';

const senate = sortCandidatesAlphabetically(US_SENATE);

describe('CompareView', () => {
  it('lists every candidate A–Z on the chosen issue, in their own words', async () => {
    const user = userEvent.setup();
    const onOpenCandidate = vi.fn();
    render(
      <CompareView
        office="U.S. Senate"
        candidates={senate}
        picks={[{ candidateId: senate[1].id, leaning: 'considering', timestamp: 1 }]}
        onBack={vi.fn()}
        onOpenCandidate={onOpenCandidate}
      />
    );
    expect(screen.getByRole('heading', { name: 'U.S. Senate' })).toHaveFocus();
    const cards = screen.getAllByRole('article');
    expect(cards.map((c) => c.getAttribute('aria-label'))).toEqual([
      'Shannon W. Bray',
      'Roy Cooper',
      'Michael Dublin',
      'Michael Whatley',
    ]);
    expect(within(cards[1]).getByText(/grocery/)).toBeInTheDocument();
    expect(within(cards[1]).getByText('Your leaning: Deciding')).toBeInTheDocument();

    const tabs = screen.getAllByRole('tab');
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    await user.click(tabs[1]);
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    expect(within(screen.getAllByRole('article')[1]).queryByText(/grocery/)).not.toBeInTheDocument();

    await user.keyboard('{ArrowLeft}');
    expect(tabs[0]).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Michael Dublin' }));
    expect(onOpenCandidate).toHaveBeenCalledWith(senate[2]);
  });

  it('keeps a candidate with no statement and says so', () => {
    const quiet: Candidate = { ...senate[0], id: 'quiet', name: 'Quinn Quiet', positions: [] };
    render(
      <CompareView
        office="U.S. Senate"
        candidates={[...senate.slice(0, 1), quiet]}
        picks={[]}
        onBack={vi.fn()}
        onOpenCandidate={vi.fn()}
      />
    );
    const card = screen.getByRole('article', { name: 'Quinn Quiet' });
    expect(within(card).getByText('No statement found.')).toBeInTheDocument();
  });

  it('only offers a comparison for contested races with positions', () => {
    expect(canCompare(senate)).toBe(true);
    expect(canCompare(senate.slice(0, 1))).toBe(false);
    expect(canCompare(senate.map((c) => ({ ...c, positions: [] })))).toBe(false);
    expect(issuesFor(senate).map((i) => i.name)).toEqual(['Economy', 'Public Safety']);
  });
});
