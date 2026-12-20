import { describe, expect, it } from 'vitest';
import { countEndpoint, countPageView, countUrl, shouldCount } from './pageCount';

const nav = (extra: Record<string, unknown> = {}) => ({ ...extra }) as unknown as Navigator;
const loc = { pathname: '/votr/', search: '?street=1 Main St', hash: '#x' } as Location;

describe('cookieless page counts', () => {
  it('is off without a valid site code', () => {
    expect(countEndpoint(undefined)).toBeNull();
    expect(countEndpoint('')).toBeNull();
    expect(countEndpoint('evil.com/x')).toBeNull();
    expect(countPageView(undefined, loc, nav())).toBeNull();
  });

  it('sends only the path, never the query or hash', () => {
    const url = countPageView('votr', loc, nav());
    expect(url).toMatch(/^https:\/\/votr\.goatcounter\.com\/count\?p=%2Fvotr%2F&rnd=\d+$/);
    expect(url).not.toContain('Main');
    expect(url).not.toContain('#');
  });

  it('respects Do Not Track and Global Privacy Control', () => {
    expect(shouldCount(nav({ doNotTrack: '1' }))).toBe(false);
    expect(shouldCount(nav({ globalPrivacyControl: true }))).toBe(false);
    expect(shouldCount(nav())).toBe(true);
    expect(countPageView('votr', loc, nav({ doNotTrack: '1' }))).toBeNull();
  });

  it('builds a count URL with a cache buster', () => {
    expect(countUrl('https://a.goatcounter.com/count', '/votr/', 123456)).toBe(
      'https://a.goatcounter.com/count?p=%2Fvotr%2F&rnd=23456',
    );
  });
});
