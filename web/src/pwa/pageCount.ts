/**
 * Cookieless page counts (decided December 19, 2026).
 *
 * Sends only the page path to GoatCounter through an image request. No cookies,
 * no query string, no hash, no referrer, no address, no picks. Off unless the
 * build sets VITE_GOATCOUNTER_CODE. Respects Do Not Track and Global Privacy Control.
 */
export function countEndpoint(code: string | undefined): string | null {
  if (!code || !/^[a-z0-9-]+$/i.test(code)) return null;
  return `https://${code}.goatcounter.com/count`;
}

export function shouldCount(nav: Navigator = navigator): boolean {
  const n = nav as Navigator & { globalPrivacyControl?: boolean; doNotTrack?: string | null };
  if (n.globalPrivacyControl) return false;
  if (n.doNotTrack === '1') return false;
  return true;
}

export function countUrl(endpoint: string, path: string, now = Date.now()): string {
  const params = new URLSearchParams({ p: path, rnd: String(now % 100000) });
  return `${endpoint}?${params.toString()}`;
}

export function countPageView(
  code: string | undefined = import.meta.env.VITE_GOATCOUNTER_CODE,
  loc: Location = window.location,
  nav: Navigator = navigator,
): string | null {
  const endpoint = countEndpoint(code);
  if (!endpoint || !shouldCount(nav)) return null;
  const url = countUrl(endpoint, loc.pathname);
  const img = new Image();
  img.referrerPolicy = 'no-referrer';
  img.src = url;
  return url;
}

/** True when this build counts page views. Privacy copy reads this so it never overstates. */
export const COUNTING_ON = countEndpoint(import.meta.env.VITE_GOATCOUNTER_CODE) !== null;

export const PRIVACY_LINE = COUNTING_ON
  ? 'Your address and picks stay on this device. We count page visits without cookies, and never send your address or picks.'
  : 'Your address and picks stay on this device. Nothing is sent to a server.';
