import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import EmbedCard from './EmbedCard';

describe('EmbedCard', () => {
  it('links out to VOTR in a new tab and never asks for an address', () => {
    render(<EmbedCard now={new Date('2026-12-19T12:00:00')} />);
    const link = screen.getByRole('link', { name: 'Look up my ballot' });
    expect(link).toHaveAttribute('href', 'https://vjreo.github.io/votr/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByTestId('embed-date')).toHaveTextContent(/was Tuesday, November 3, 2026/);
  });

  it('shows the next deadline before the election', () => {
    render(<EmbedCard now={new Date('2026-10-01T12:00:00')} />);
    expect(screen.getByTestId('embed-date')).toHaveTextContent(/Voter Registration: Oct 9/);
  });
});
