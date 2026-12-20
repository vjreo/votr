/** Register the offline service worker in production builds only. */
export function registerServiceWorker(nav: Navigator = navigator, base = import.meta.env.BASE_URL): boolean {
  if (!import.meta.env.PROD || !('serviceWorker' in nav)) return false;
  window.addEventListener('load', () => {
    nav.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => {
      // Offline support is a bonus. The site works without it.
    });
  });
  return true;
}
