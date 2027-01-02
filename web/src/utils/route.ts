import { useSyncExternalStore } from 'react';

/**
 * Screens live in the URL hash (#/race/..., #/plan), so the browser's Back
 * button and a refresh stay inside the app. The hash is never sent to a
 * server. Anything that does not start with "#/" (a section link, a skip
 * link, a shared #plan=) is the front screen.
 */
export interface Route {
  hash: string;
  /** True while stepping through the voter's own issues instead of the whole ballot. */
  queued: boolean;
  /** The hash this screen was opened from, when the app opened it. */
  from?: string;
}

/** The plain list of races, one tap from the map. */
export const LIST_SCREEN = '#/list';

function read(): Route {
  const state = window.history.state as { votrQueued?: boolean; votrFrom?: string } | null;
  return { hash: window.location.hash, queued: !!state?.votrQueued, from: state?.votrFrom };
}

let current = read();
const listeners = new Set<() => void>();

function set(next: Route) {
  if (next.hash === current.hash && next.queued === current.queued && next.from === current.from) return;
  current = next;
  listeners.forEach((l) => l());
}

const sync = () => set(read());

window.addEventListener('popstate', sync);
window.addEventListener('hashchange', sync);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const screenOf = (hash: string) => (hash.startsWith('#/') ? hash : '');

/** Open a screen. `replace` swaps the current one, so Back skips it. */
export function go(hash: string, { replace = false, queued = false } = {}): void {
  const state = { votrFrom: replace ? current.from : current.hash, votrQueued: queued };
  const url = hash || window.location.pathname + window.location.search;
  if (replace) window.history.replaceState(state, '', url);
  else window.history.pushState(state, '', url);
  sync();
}

/** The app's own Back: step back in history when that is the parent, else swap the parent in. */
export function up(parent: string): void {
  if (current.from !== undefined && screenOf(current.from) === screenOf(parent)) {
    // Draw the parent now. The history step lands a moment later on the same screen.
    set({ hash: current.from, queued: current.queued });
    window.history.back();
  } else {
    go(parent, { replace: true, queued: current.queued });
  }
}

/** The current screen: the hash when it names one, '' for the front screen. */
export function useRoute(): Route & { screen: string } {
  const route = useSyncExternalStore(subscribe, () => current);
  return { ...route, screen: screenOf(route.hash) };
}

/** Path pieces after "#/", decoded. A malformed one is left as typed. */
export function routeParts(screen: string): string[] {
  return screen
    .slice(2)
    .split('/')
    .filter(Boolean)
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    });
}
