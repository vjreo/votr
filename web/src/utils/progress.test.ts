import { describe, expect, it } from 'vitest';
import { buildIcs, contestStatus, measureStatus } from './progress';

describe('progress', () => {
  it('reads a race as saved, deciding or not started', () => {
    expect(contestStatus(['a', 'b'], [])).toBe('not-started');
    expect(contestStatus(['a', 'b'], [{ candidateId: 'b', leaning: 'considering', timestamp: 1 }])).toBe('deciding');
    expect(contestStatus(['a', 'b'], [{ candidateId: 'a', leaning: 'unlikely', timestamp: 1 }])).toBe('deciding');
    expect(contestStatus(['a', 'b'], [{ candidateId: 'a', leaning: 'likely', timestamp: 1 }])).toBe('saved');
    expect(contestStatus(['a'], [{ candidateId: 'z', leaning: 'likely', timestamp: 1 }])).toBe('not-started');
  });

  it('reads a ballot question the same way', () => {
    expect(measureStatus(undefined)).toBe('not-started');
    expect(measureStatus({ measureId: 'm', leaning: 'undecided', timestamp: 1 })).toBe('deciding');
    expect(measureStatus({ measureId: 'm', leaning: 'against', timestamp: 1 })).toBe('saved');
  });

  it('builds an all-day calendar file on the device', () => {
    const ics = buildIcs(
      [{ name: 'Election Day, NC', date: '2026-11-03', note: 'Polls 6:30\; bring ID' }],
      new Date('2026-10-01T12:00:00Z'),
    );
    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261103');
    expect(ics).toContain('DTEND;VALUE=DATE:20261104');
    expect(ics).toContain('SUMMARY:Election Day\\, NC');
    expect(ics).toContain('DESCRIPTION:Polls 6:30\\; bring ID');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
});
