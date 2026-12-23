import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { charlotteLocation } from '../test/fixtures';
import AddressEntry, { geoErrorMessage } from './AddressEntry';
import * as lookup from '../utils/lookup';

vi.mock('../utils/lookup', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/lookup')>();
  return {
    ...actual,
    lookupFromAddress: vi.fn(),
    lookupFromGeolocation: vi.fn(),
    suggestAddresses: vi.fn(async () => []),
  };
});

const lookupFromAddress = vi.mocked(lookup.lookupFromAddress);
const lookupFromGeolocation = vi.mocked(lookup.lookupFromGeolocation);
const suggestAddresses = vi.mocked(lookup.suggestAddresses);

describe('geoErrorMessage', () => {
  it('maps geolocation codes and error objects', () => {
    expect(geoErrorMessage({ code: 1 })).toMatch(/Location is blocked/);
    expect(geoErrorMessage({ code: 2 })).toMatch(/Could not read your location/);
    expect(geoErrorMessage({ code: 3 })).toMatch(/Could not read your location/);
    expect(geoErrorMessage(new Error('typed failure'))).toBe('typed failure');
    expect(geoErrorMessage('nope')).toMatch(/Something went wrong/);
  });
});

describe('AddressEntry', () => {
  it('says when election day has passed', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 15));
    render(<AddressEntry onSubmit={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent(/Tuesday, November 3, 2026/);
    expect(screen.getByRole('status')).toHaveTextContent(/Look up your address to see the official results/);
    expect(document.querySelector('.entry__election-date')).toHaveTextContent('Tuesday, November 3, 2026');
  });

  beforeEach(() => {
    lookupFromAddress.mockReset();
    lookupFromGeolocation.mockReset();
    suggestAddresses.mockReset();
    suggestAddresses.mockResolvedValue([]);
  });

  it('looks up a typed address on the device and continues to the ballot', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    lookupFromAddress.mockResolvedValue({ location: charlotteLocation, unmatched: [] });
    render(<AddressEntry onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText(/Street address and ZIP/), '100 N Tryon St, 28202');
    await user.click(screen.getByRole('button', { name: 'Look up' }));

    // Every district matched, so the lookup goes straight to the ballot.
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(charlotteLocation));
    expect(lookupFromAddress).toHaveBeenCalledWith('100 N Tryon St, 28202');
    expect(screen.queryByRole('heading', { name: 'Your districts' })).not.toBeInTheDocument();
  });

  it('shows unmatched districts and GPS errors', async () => {
    const user = userEvent.setup();
    lookupFromAddress.mockResolvedValue({
      location: charlotteLocation,
      unmatched: ['NC Senate'],
    });
    lookupFromGeolocation.mockRejectedValue({ code: 1 });
    render(<AddressEntry onSubmit={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Use my location' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Location is blocked/);
    expect(screen.getByRole('button', { name: 'Use my location' })).toHaveFocus();

    await user.type(screen.getByLabelText(/Street address and ZIP/), '100 Main');
    await user.click(screen.getByRole('button', { name: 'Look up' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Unmatched: NC Senate');
  });

  it('returns to the address field, tied to the error, when a lookup fails', async () => {
    const user = userEvent.setup();
    lookupFromAddress.mockRejectedValue(new Error('No such address'));
    render(<AddressEntry onSubmit={vi.fn()} />);
    const input = screen.getByLabelText(/Street address and ZIP/);
    await user.type(input, '1 Nowhere Rd');
    await user.click(screen.getByRole('button', { name: 'Look up' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No such address');
    expect(input).toHaveFocus();
    expect(input).toHaveValue('1 Nowhere Rd');
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription('No such address');
  });

  it('lets the voter pick a district by hand', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<AddressEntry onSubmit={onSubmit} />);
    await user.click(screen.getByRole('button', { name: 'Pick my area by hand' }));
    expect(screen.getByRole('heading', { name: 'Pick your area' })).toHaveFocus();
    await user.click(screen.getByLabelText('No'));
    await user.click(screen.getByRole('button', { name: /NC-8/ }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        district: 'NC-8',
        countyId: 'ocd-division/country:us/state:nc/county:mecklenburg',
        municipalityId: null,
        lookupSource: 'manual',
      })
    );
  });

  it('fills a suggestion, then shows sources', async () => {
    const user = userEvent.setup();
    suggestAddresses.mockResolvedValue([
      { label: '100 MAIN ST, 28202', query: '100 MAIN ST, 28202' },
    ]);
    lookupFromAddress.mockResolvedValue({ location: charlotteLocation, unmatched: ['NC Senate'] });
    render(<AddressEntry onSubmit={vi.fn()} />);

    await user.type(screen.getByLabelText(/Street address and ZIP/), '100 MAIN');
    const option = await screen.findByRole('option', { name: '100 MAIN ST, 28202' });
    await user.click(option);
    await screen.findByRole('heading', { name: 'Your districts' });
    expect(lookupFromAddress).toHaveBeenCalledWith('100 MAIN ST, 28202');

    await user.click(screen.getByRole('button', { name: 'Change' }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await user.click(screen.getByRole('button', { name: 'Sources' }));
    expect(screen.getByRole('heading', { name: 'About & sources' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'NCSBE Voter Search' })).toHaveAttribute(
      'href',
      'https://vt.ncsbe.gov/reglkup/'
    );
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { name: 'Your ballot has more on it than you think.' })).toBeInTheDocument();
  });

  it('moves the active suggestion with the keyboard', async () => {
    const user = userEvent.setup();
    suggestAddresses.mockResolvedValue([
      { label: '100 MAIN ST, 28202', query: '100 MAIN ST, 28202' },
      { label: '101 MAIN ST, 28202', query: '101 MAIN ST, 28202' },
    ]);
    lookupFromAddress.mockResolvedValue({ location: charlotteLocation, unmatched: [] });
    const onSubmit = vi.fn();
    render(<AddressEntry onSubmit={onSubmit} />);
    const input = screen.getByLabelText(/Street address and ZIP/);
    await user.type(input, '100 MAIN');
    await screen.findAllByRole('option');
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}{Enter}');
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(charlotteLocation));
    expect(lookupFromAddress).toHaveBeenCalledWith('100 MAIN ST, 28202');
  });

  it('hides suggestions when the on-device lookup fails', async () => {
    const user = userEvent.setup();
    suggestAddresses.mockRejectedValue(new Error('pack missing'));
    render(<AddressEntry onSubmit={vi.fn()} />);
    await user.type(screen.getByLabelText(/Street address and ZIP/), '100 MAIN');
    await waitFor(() => expect(screen.queryByRole('option')).not.toBeInTheDocument());
  });
});
