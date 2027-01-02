import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MECKLENBURG_2026, US_HOUSE_NC14, US_SENATE, type Candidate } from '../data/ballot';
import { charlotteLocation, huntersvilleLocation } from '../test/fixtures';
import YourBallot, { groupCandidates } from './YourBallot';

const noop = {
  onChangeAddress: vi.fn(),
  onCandidatePick: vi.fn(),
  onMeasurePick: vi.fn(),
  onClearAll: vi.fn(),
};

// These cover the plain list. The map has its own tests in BallotMap.test.tsx.
beforeEach(() => {
  window.history.replaceState(null, '', '/#/list');
  window.dispatchEvent(new PopStateEvent('popstate'));
});

function renderBallot(
  overrides: Partial<ComponentProps<typeof YourBallot>> = {}
) {
  return render(
    <YourBallot
      location={charlotteLocation}
      candidatePicks={[]}
      measurePicks={[]}
      {...noop}
      {...overrides}
    />
  );
}

describe('groupCandidates', () => {
  it('sorts last names A–Z and uses the same contest structure for every candidate', () => {
    const groups = groupCandidates([...US_SENATE, ...US_HOUSE_NC14]);
    expect(groups.map((g) => g.level)).toEqual(['federal']);
    const senate = groups[0].contests.find((c) => c.office === 'U.S. Senate');
    expect(senate?.candidates.map((c) => c.name)).toEqual([
      'Shannon W. Bray',
      'Roy Cooper',
      'Michael Dublin',
      'Michael Whatley',
    ]);
    const house = groups[0].contests.find((c) => c.office === 'U.S. House NC-14');
    expect(house?.candidates.map((c) => c.name)).toEqual(['Tim Moore', 'Lakesha Womack']);
  });

  it('orders office levels and falls back for unknown levels', () => {
    const extra: Candidate = {
      ...MECKLENBURG_2026,
      id: 'x',
      name: 'Ada Zebra',
      party: 'Unaffiliated',
      office: 'Mystery Office',
      officeLevel: 'mystery' as Candidate['officeLevel'],
      district: null,
      positions: [],
      sources: [],
      dataStatus: 'incomplete',
    };
    const groups = groupCandidates([extra, US_SENATE[0]]);
    expect(groups[0].level).toBe('federal');
    expect(groups[1].label).toBe('mystery');
  });
});

/** Open one race or question from the ballot list. */
async function openRow(user: ReturnType<typeof userEvent.setup>, name: string) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await user.click(screen.getByRole('button', { name: new RegExp(`^${escaped} `) }));
}

describe('YourBallot', () => {
  it('lists U.S. Senate candidates alphabetically with equal layout and no party colors', async () => {
    const user = userEvent.setup();
    renderBallot();
    await openRow(user, 'U.S. Senate');
    expect(screen.getByRole('heading', { level: 1, name: 'U.S. Senate' })).toHaveFocus();
    const race = screen.getByRole('article', { name: 'U.S. Senate' });
    const buttons = within(race)
      .getAllByRole('button')
      .filter((btn) => btn.classList.contains('ballot__candidate'));
    expect(buttons.map((btn) => within(btn).getByText(/Bray|Cooper|Dublin|Whatley/).textContent)).toEqual([
      'Shannon W. Bray',
      'Roy Cooper',
      'Michael Dublin',
      'Michael Whatley',
    ]);
    for (const btn of buttons) {
      expect(btn.className).toContain('ballot__candidate');
      expect(btn.className).not.toMatch(/democrat|republican/i);
      expect(btn.querySelector('.ballot__candidate-name')).toBeTruthy();
      expect(btn.querySelector('.ballot__candidate-party')).toBeTruthy();
    }
    expect(within(race).getByText('Democratic')).toBeTruthy();
    expect(within(race).getByText('Republican')).toBeTruthy();
  });

  it('puts the Republican last-name-first in NC-14', async () => {
    const user = userEvent.setup();
    renderBallot();
    await openRow(user, 'U.S. House NC-14');
    const race = screen.getByRole('article', { name: 'U.S. House NC-14' });
    const names = [...race.querySelectorAll('.ballot__candidate-name')].map((el) => el.textContent);
    expect(names).toEqual(['Tim Moore', 'Lakesha Womack']);
  });

  it('says the election has passed and hides the countdown', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 15));
    renderBallot();
    expect(screen.getByRole('status')).toHaveTextContent(/Election Day was/);
    expect(screen.getByRole('button', { name: 'See official results' })).toBeInTheDocument();
    expect(screen.queryByText(/days left/)).not.toBeInTheDocument();
    vi.useRealTimers();
  });

  it('opens official results for this ballot and returns focus', async () => {
    const user = userEvent.setup();
    renderBallot();
    await user.click(screen.getByRole('button', { name: 'Official results' }));
    expect(screen.getByRole('heading', { name: 'Official results' })).toHaveFocus();
    expect(await screen.findByText('Official')).toBeInTheDocument();
    expect(screen.getByText('Roy Cooper')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /HOUSING BONDS/ })).toBeInTheDocument();
    expect(screen.queryByText(/leading|winner/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Go back to ballot' }));
    expect(document.getElementById('open-results')).toHaveFocus();
  });

  it('shows each question on its own screen with what a yes or no vote does', async () => {
    const user = userEvent.setup();
    renderBallot();
    await openRow(user, 'Photo ID amendment');
    expect(screen.getByText(/amend the constitution so that all voters/)).toBeInTheDocument();
    expect(screen.getByText(/leave the constitution as it is/)).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name: 'Easy to miss' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('heading', { name: "Each side's case" }).length).toBeGreaterThan(0);
    expect(screen.queryByText('Draft for review')).not.toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name: 'Case for' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('heading', { name: 'Case against' }).length).toBeGreaterThan(0);
    const wording = screen.getAllByText('Official ballot wording')[0].closest('details');
    expect(wording).not.toHaveAttribute('open');
    const forButton = screen.getAllByRole('button', { name: 'For' })[0];
    expect(forButton).toHaveAttribute('type', 'button');

    await user.click(screen.getByRole('button', { name: 'Your ballot' }));
    await openRow(user, 'Charlotte housing bonds');
    expect(screen.getByRole('heading', { level: 1, name: 'Charlotte housing bonds' })).toHaveFocus();
    expect(screen.getAllByText(/Estimated tax impact/)[0].className).toContain('measure__tax');
  });

  it('shows Charlotte bonds in the city and hides them outside', () => {
    const { unmount } = renderBallot();
    expect(screen.getByText('Charlotte Bond Votes')).toBeInTheDocument();
    expect(screen.getByText('Charlotte transportation bonds')).toBeInTheDocument();
    expect(screen.getByText('Charlotte housing bonds')).toBeInTheDocument();
    expect(screen.getByText('Charlotte neighborhood bonds')).toBeInTheDocument();
    unmount();
    renderBallot({ location: huntersvilleLocation });
    expect(screen.queryByText('Charlotte Bond Votes')).not.toBeInTheDocument();
    expect(screen.getByText(huntersvilleLocation.address)).toBeInTheDocument();
  });

  it('opens a candidate, then settings and dates', async () => {
    const user = userEvent.setup();
    const onCandidatePick = vi.fn();
    const onChangeAddress = vi.fn();
    renderBallot({ onCandidatePick, onChangeAddress });

    await openRow(user, 'U.S. House NC-14');
    await user.click(screen.getByText('Tim Moore'));
    expect(screen.getByRole('heading', { name: 'Tim Moore' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Go back to U.S. House NC-14' }));
    expect(screen.getByRole('heading', { level: 1, name: 'U.S. House NC-14' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Your ballot' }));
    expect(screen.getByRole('heading', { name: 'Your ballot' })).toBeInTheDocument();
    expect(document.getElementById('row-race-u-s-house-nc-14')).toHaveFocus();

    await user.click(screen.getByRole('button', { name: /100 N TRYON ST/ }));
    expect(onChangeAddress).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('heading', { name: 'Settings' })).toHaveFocus();
    expect(screen.getByText(/haven't saved any picks/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Go back to ballot' }));
    expect(document.getElementById('nav-settings')).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Dates' }));
    expect(screen.getByRole('heading', { name: 'Key Dates' })).toHaveFocus();
    expect(screen.getByText('Election Day')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Go back to ballot' }));
    expect(document.getElementById('nav-dates')).toHaveFocus();
  });

  it('toggles measure picks and confirms clearing saved data', async () => {
    const user = userEvent.setup();
    const onMeasurePick = vi.fn();
    const onClearAll = vi.fn();
    renderBallot({
      onMeasurePick,
      onClearAll,
      candidatePicks: [{ candidateId: US_HOUSE_NC14[0].id, leaning: 'likely', timestamp: 1 }],
      measurePicks: [{ measureId: 'nc-amend-photo-id-2026', leaning: 'for', timestamp: 2 }],
    });

    expect(screen.getByRole('button', { name: /^U\.S\. House NC-14 .*Decided/ })).toBeInTheDocument();
    await openRow(user, 'Photo ID amendment');
    const forButton = screen.getAllByRole('button', { name: 'For' })[0];
    expect(forButton).toHaveAttribute('aria-pressed', 'true');
    await user.click(forButton);
    expect(onMeasurePick).toHaveBeenCalledWith('nc-amend-photo-id-2026', null);
    await user.click(screen.getAllByRole('button', { name: 'Against' })[0]);
    expect(onMeasurePick).toHaveBeenCalledWith('nc-amend-photo-id-2026', 'against');
    await user.click(screen.getAllByRole('button', { name: 'Not sure' })[0]);
    expect(onMeasurePick).toHaveBeenCalledWith('nc-amend-photo-id-2026', 'undecided');

    await user.click(screen.getByRole('button', { name: 'Your ballot' }));
    await openRow(user, 'Charlotte transportation bonds');
    await user.click(screen.getAllByRole('button', { name: 'Yes' })[0]);
    expect(onMeasurePick).toHaveBeenCalledWith('clt-bonds-transportation-2026', 'for');

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: 'Clear my picks' }));
    expect(screen.getByText(/^Are you sure/)).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Clear my picks' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Clear my picks' }));
    await user.click(screen.getByRole('button', { name: 'Yes, clear everything' }));
    expect(onClearAll).toHaveBeenCalled();
  });

  it('shows the judge, clerk, and district races, with no missing-races notice', () => {
    renderBallot({ location: { ...charlotteLocation, ncHouse: '102', commission: '4', superiorCourt: '26F' } });
    expect(screen.queryByRole('region', { name: /official ballot has more|may have one more/ })).toBeNull();
    for (const office of [
      'NC Superior Court Judge District 26F Seat 01',
      'NC District Court Judge District 26 Seat 06 (Unexpired)',
      'NC House District 102',
      'Mecklenburg Commission District 4',
      'Mecklenburg Clerk of Superior Court',
      'Mecklenburg Soil and Water Conservation District Supervisor',
    ]) {
      expect(screen.getByText(office)).toBeInTheDocument();
    }
    expect(screen.queryByText('NC House District 99')).toBeNull();
  });

  it('asks for the address again when a saved location has no Superior Court district', () => {
    renderBallot({ location: charlotteLocation });
    const notice = screen.getByRole('region', { name: 'Your ballot may have one more race' });
    expect(notice).toHaveTextContent('Enter your street address again to check.');
    expect(notice).toHaveTextContent('NC Superior Court Judge');
  });

  it('stays in the app on browser Back, and reopens the same screen after a refresh', async () => {
    const user = userEvent.setup();
    const first = renderBallot();
    await openRow(user, 'U.S. House NC-14');
    await user.click(screen.getByText('Tim Moore'));
    expect(window.location.hash).toMatch(/^#\/race\/race-u-s-house-nc-14\/candidate\//);

    // A refresh mounts the app again at the same URL.
    first.unmount();
    renderBallot();
    expect(screen.getByRole('heading', { level: 1, name: 'Tim Moore' })).toBeInTheDocument();

    act(() => window.history.back());
    expect(await screen.findByRole('heading', { level: 1, name: 'U.S. House NC-14' })).toHaveFocus();
    act(() => window.history.back());
    expect(await screen.findByRole('heading', { level: 1, name: 'Your ballot' })).toBeInTheDocument();
  });

  it('shows the list when the URL names a race that is not on this ballot', () => {
    window.location.hash = '#/race/race-u-s-house-nc-8';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    renderBallot();
    expect(screen.getByRole('heading', { level: 1, name: 'Your ballot' })).toBeInTheDocument();
  });

  it('links official sources with rel=noopener', async () => {
    const user = userEvent.setup();
    renderBallot();
    await user.click(screen.getByText('Sources'));
    const voterSearch = screen.getAllByRole('link', { name: 'NCSBE Voter Search' })[0];
    expect(voterSearch).toHaveAttribute('href', 'https://vt.ncsbe.gov/reglkup/');
    expect(voterSearch).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: 'Mecklenburg BOE' })).toHaveAttribute(
      'href',
      'https://www.mecknc.gov/boe'
    );
  });
});

describe('YourBallot redesign', () => {
  it('shows districts as chips, progress, and a status on each race', async () => {
    const user = userEvent.setup();
    renderBallot({
      candidatePicks: [{ candidateId: US_SENATE[0].id, leaning: 'likely', timestamp: 1 }],
    });
    const chips = screen.getByRole('list', { name: 'Your districts' });
    expect(within(chips).getByRole('button', { name: 'House NC-14' })).toBeInTheDocument();
    await user.click(within(chips).getByRole('button', { name: 'House NC-14' }));
    expect(within(chips).getByRole('button', { name: 'House NC-14' })).toHaveAttribute('aria-expanded', 'true');

    expect(screen.getByText(/^1 of \d+ decided$/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^U\.S\. Senate .*Decided/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^U\.S\. House NC-14 .*To decide/ })).toBeInTheDocument();
    await openRow(user, 'U.S. Senate');
    expect(within(screen.getByRole('article', { name: 'U.S. Senate' })).getByText('Decided')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Your ballot' }));
    expect(screen.getByRole('navigation', { name: 'Ballot sections' })).toBeInTheDocument();
  });

  it('opens a side-by-side comparison and returns focus to it', async () => {
    const user = userEvent.setup();
    renderBallot();
    await openRow(user, 'U.S. Senate');
    const senate = screen.getByRole('article', { name: 'U.S. Senate' });
    await user.click(within(senate).getByRole('button', { name: /Compare side by side/ }));
    expect(screen.getByRole('heading', { name: 'U.S. Senate' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Roy Cooper' }));
    expect(screen.getByRole('button', { name: 'Go back to U.S. Senate comparison' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Go back to U.S. Senate comparison' }));
    expect(screen.getByRole('heading', { name: 'U.S. Senate' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to U.S. Senate' }));
    expect(screen.getByRole('heading', { level: 1, name: 'U.S. Senate' })).toBeInTheDocument();
  });

  it('steps through the ballot one item at a time with Next', async () => {
    const user = userEvent.setup();
    renderBallot();
    await openRow(user, 'U.S. House NC-14');
    expect(screen.getByText(/^Ballot · 1 of \d+$/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next: U.S. Senate' }));
    expect(screen.getByRole('heading', { level: 1, name: 'U.S. Senate' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(screen.getByRole('heading', { level: 1, name: 'U.S. House NC-14' })).toBeInTheDocument();
  });

  it('keeps leanings hidden on My plan until Show', async () => {
    const user = userEvent.setup();
    renderBallot({
      candidatePicks: [{ candidateId: US_SENATE[0].id, leaning: 'likely', timestamp: 1 }],
      measurePicks: [{ measureId: 'nc-amend-photo-id-2026', leaning: 'against', timestamp: 2 }],
    });
    await user.click(screen.getByRole('button', { name: 'My plan' }));
    expect(screen.getByRole('heading', { name: 'My voting plan' })).toHaveFocus();
    expect(screen.queryByText(/Roy Cooper/)).not.toBeInTheDocument();
    expect(screen.getAllByText('Decided').length).toBe(2);
    await user.click(screen.getByRole('button', { name: 'Show' }));
    expect(screen.getByText('Likely: Roy Cooper')).toBeInTheDocument();
    expect(screen.getByText('Against')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Bring a photo ID/ })).toHaveAttribute(
      'href',
      'https://www.ncsbe.gov/voting/voter-id'
    );
  });
});
