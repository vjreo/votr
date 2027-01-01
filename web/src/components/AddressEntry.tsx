import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { UserLocation } from '../utils/storage';
import { DATA_PROVENANCE, ELECTION, NC_VOTER_SEARCH_URL, OFFICIAL_SOURCES, electionPassedNote, formatDate } from '../data/ballot';
import ShareVotr from './ShareVotr';
import DistrictRows from './DistrictRows';
import { go, up, useRoute } from '../utils/route';
import { COUNTING_ON } from '../pwa/pageCount';
import {
  DISTRICTS_ATTRIBUTION,
  lookupFromAddress,
  lookupFromGeolocation,
  manualLocation,
  suggestAddresses,
  type AddressSuggestion,
  type LookupResult,
} from '../utils/lookup';
import { LANG, setLang, t } from '../i18n';
import { electionName } from '../i18n/content';
import roadPoster from '../assets/posters/road-to-the-polls.webp';

interface Props {
  onSubmit: (location: UserLocation) => void;
  /** Focus the heading on arrival, when the voter came from another step. */
  takeFocus?: boolean;
}

type Step = 'home' | 'result' | 'manual' | 'about';

const DISTRICTS: { id: 'NC-8' | 'NC-12' | 'NC-14'; name: string; desc: string }[] = [
  { id: 'NC-12', name: 'NC-12', desc: t('areaCentral') },
  { id: 'NC-14', name: 'NC-14', desc: t('areaWestNorth') },
  { id: 'NC-8', name: 'NC-8', desc: t('areaEast') },
];

export function geoErrorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = (err as GeolocationPositionError).code;
    if (code === 1) {
      return t('geoBlocked');
    }
    if (code === 2 || code === 3) {
      return t('geoUnreadable');
    }
  }
  if (err instanceof Error && err.message) return err.message;
  return t('geoFailed');
}

export default function AddressEntry({ onSubmit, takeFocus = false }: Props) {
  const { screen } = useRoute();
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LookupResult | null>(null);
  const step: Step =
    screen === '#/area' ? 'manual' : screen === '#/sources' ? 'about' : screen === '#/districts' && result ? 'result' : 'home';
  const [isCharlotte, setIsCharlotte] = useState(true);
  const [status, setStatus] = useState('');
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [openSuggest, setOpenSuggest] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listId = useId();
  const suggestGen = useRef(0);
  const busyRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef<Step | null>(null);
  const errorId = useId();
  const searchWrapRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const sync = () => {
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.documentElement.style.setProperty('--keyboard-inset', `${inset}px`);
    };
    sync();
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    return () => {
      vv.removeEventListener('resize', sync);
      vv.removeEventListener('scroll', sync);
      document.documentElement.style.removeProperty('--keyboard-inset');
    };
  }, []);

  // Each step after the first screen starts on its own heading.
  useLayoutEffect(() => {
    if (shownStep.current === step) return;
    const first = shownStep.current === null;
    shownStep.current = step;
    if (!first || takeFocus) headingRef.current?.focus();
  }, [step, takeFocus]);

  const showResult = (next: LookupResult) => {
    // Every district matched: go straight to the ballot, where the
    // districts show as chips. Only a partial match stops here to say so.
    if (next.unmatched.length === 0) {
      setStatus(t('districtsFound'));
      onSubmit(next.location);
      return;
    }
    setResult(next);
    setError(null);
    setSuggestions([]);
    setOpenSuggest(false);
    go('#/districts');
    setStatus(t('districtsFound'));
  };

  const runLookup = async (fn: () => Promise<LookupResult>, pending: string, onFail?: () => void) => {
    // The controls stay enabled so focus is not lost; a second press does nothing.
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    setStatus(pending);
    try {
      showResult(await fn());
    } catch (err) {
      setError(geoErrorMessage(err));
      setStatus('');
      suggestGen.current++;
      setSuggestions([]);
      setOpenSuggest(false);
      onFail?.();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleLocation = () => runLookup(lookupFromGeolocation, t('matchingLocation'));

  const lookupTyped = (value: string) => {
    if (!value.trim()) return;
    return runLookup(() => lookupFromAddress(value.trim()), t('lookingUpAddress'), () => inputRef.current?.focus());
  };

  const handleAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeIndex >= 0 && suggestions[activeIndex]) {
      const pick = suggestions[activeIndex];
      setAddress(pick.query);
      lookupTyped(pick.query);
      return;
    }
    lookupTyped(address);
  };

  useEffect(() => {
    const q = address.trim();
    if (step !== 'home' || q.length < 3) {
      setSuggestions([]);
      setOpenSuggest(false);
      setActiveIndex(-1);
      return;
    }
    const gen = ++suggestGen.current;
    const timer = window.setTimeout(() => {
      suggestAddresses(q)
        .then((next) => {
          if (gen !== suggestGen.current) return;
          setSuggestions(next);
          setOpenSuggest(next.length > 0);
          setActiveIndex(-1);
        })
        .catch(() => {
          if (gen !== suggestGen.current) return;
          setSuggestions([]);
          setOpenSuggest(false);
        });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [address, step]);

  const handleManualSelect = (district: 'NC-8' | 'NC-12' | 'NC-14') => {
    onSubmit(manualLocation(address, district, isCharlotte));
  };

  const goHome = () => {
    setError(null);
    up('');
  };

  const compactFooter = step !== 'about';
  const passedNote = electionPassedNote();

  return (
    <div className={`entry${step === 'home' ? ' entry--home' : ''}`}>
      <div className="entry__container">
        <a href="#main-content" className="skip-link">{t('skipToMain')}</a>

        {step === 'home' && (
          <>
            <header className="entry__header">
              <div className="entry__poster">
                <img src={roadPoster} alt="" width={800} height={762} />
              </div>
              <div className="entry__brand">
                <span className="entry__wordmark">VOTR</span>
                <span className="entry__badge">{t('nonpartisan')}</span>
                <button
                  type="button"
                  className="entry__lang"
                  lang={LANG === 'en' ? 'es' : 'en'}
                  aria-label={t('langSwitchLabel')}
                  onClick={() => setLang(LANG === 'en' ? 'es' : 'en')}
                >
                  {t('langSwitch')}
                </button>
              </div>
              <h1 ref={headingRef} tabIndex={-1} className="entry__title entry__title--hero">{t('heroTitle')}</h1>
              <p className="entry__aside">{t('heroAside')}</p>
              <p className="entry__lede">
                {t('heroLede')}
              </p>
              {LANG === 'es' && <p className="entry__lang-note">{t('contentInEnglish')}</p>}
            </header>

            <main id="main-content">
              <form
                ref={searchWrapRef}
                onSubmit={handleAddress}
                className="entry__search-wrap"
                aria-busy={busy}
              >
                <div className="entry__search">
                  <button
                    type="button"
                    className="entry__icon-btn"
                    onClick={handleLocation}
                    aria-disabled={busy}
                    aria-label={t('useMyLocation')}
                  >
                    <PinIcon />
                  </button>
                  <label className="visually-hidden" htmlFor="address">
                    {t('addressLabel')}
                  </label>
                  <input
                    id="address"
                    ref={inputRef}
                    type="text"
                    role="combobox"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    onFocus={() => {
                      setOpenSuggest(suggestions.length > 0);
                      window.setTimeout(() => {
                        searchWrapRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
                      }, 300);
                    }}
                    onBlur={() => window.setTimeout(() => setOpenSuggest(false), 120)}
                    onKeyDown={(e) => {
                      if (!openSuggest || suggestions.length === 0) return;
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setActiveIndex((i) => (i + 1) % suggestions.length);
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setActiveIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
                      } else if (e.key === 'Escape') {
                        setOpenSuggest(false);
                        setActiveIndex(-1);
                      }
                    }}
                    placeholder={t('addressLabel')}
                    className="entry__input"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    readOnly={busy}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    aria-autocomplete="list"
                    aria-expanded={openSuggest && suggestions.length > 0}
                    aria-haspopup="listbox"
                    aria-controls={listId}
                    aria-activedescendant={
                      activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined
                    }
                  />
                  <button
                    type="submit"
                    className="entry__icon-btn entry__icon-btn--go"
                    disabled={!address.trim()}
                    aria-disabled={busy || !address.trim()}
                    aria-label={t('lookUp')}
                  >
                    <ArrowIcon />
                  </button>
                </div>
                <ul
                  id={listId}
                  role="listbox"
                  className="entry__suggest"
                  hidden={!openSuggest || suggestions.length === 0}
                >
                  {suggestions.map((s, i) => (
                    <li key={s.label} role="presentation">
                      <button
                        type="button"
                        id={`${listId}-${i}`}
                        role="option"
                        aria-selected={i === activeIndex}
                        className={`entry__suggest-item${i === activeIndex ? ' is-active' : ''}`}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setAddress(s.query);
                          lookupTyped(s.query);
                        }}
                      >
                        {s.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </form>

              <p className="entry__privacy">
                <LockIcon />
                {t('addressNeverLeaves')}
              </p>

              {error && (
                <p id={errorId} className="entry__error" role="alert">{error}</p>
              )}
              <p className="visually-hidden" aria-live="polite">{status}</p>

              <button
                type="button"
                className="entry__text-link"
                onClick={() => {
                  setError(null);
                  go('#/area');
                }}
              >
                {t('pickByHand')}
              </button>

              <section className="entry__election" aria-label={t('election')}>
                <p className="entry__election-place">{t('meckCountyNc')}</p>
                <div className="entry__election-card">
                  <span className="entry__election-name">{electionName(ELECTION)}</span>
                  <span className="entry__election-date">{formatDate(ELECTION.date)}</span>
                  {passedNote && (
                    <p className="entry__passed" role="status">{passedNote} {t('lookUpForResults')}</p>
                  )}
                </div>
              </section>
            </main>
          </>
        )}

        {step === 'result' && result && (
          <main id="main-content" className="entry__result">
            <h1 ref={headingRef} tabIndex={-1} className="entry__title">{t('yourDistricts')}</h1>
            <p className="entry__result-address">{result.location.address}</p>
            <DistrictRows location={result.location} />
            {result.unmatched.length > 0 && (
              <p className="entry__error" role="status">
                {t('unmatched', { list: result.unmatched.join(', ') })}
              </p>
            )}
            <button
              type="button"
              className="btn btn--primary btn--full"
              onClick={() => onSubmit(result.location)}
            >
              {t('seeMyBallot')}
            </button>
            <button
              type="button"
              className="entry__text-link"
              onClick={() => {
                setResult(null);
                go('#/area', { replace: true });
              }}
            >
              {t('change')}
            </button>
            <ShareVotr />
          </main>
        )}

        {step === 'manual' && (
          <main id="main-content" className="entry__districts">
            <h1 ref={headingRef} tabIndex={-1} className="entry__title">{t('pickYourArea')}</h1>
            <p className="entry__district-help">
              {t('notSure')}{' '}
              <a href={NC_VOTER_SEARCH_URL} target="_blank" rel="noopener noreferrer">
                {t('confirmWithState')}
              </a>
            </p>

            <fieldset className="entry__city">
              <legend className="entry__city-legend">{t('charlotteLimits')}</legend>
              <label className="entry__city-option">
                <input
                  type="radio"
                  name="charlotte"
                  checked={isCharlotte}
                  onChange={() => setIsCharlotte(true)}
                />
                {t('yes')}
              </label>
              <label className="entry__city-option">
                <input
                  type="radio"
                  name="charlotte"
                  checked={!isCharlotte}
                  onChange={() => setIsCharlotte(false)}
                />
                {t('no')}
              </label>
            </fieldset>

            <div className="entry__district-list">
              {DISTRICTS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className="entry__district-option"
                  onClick={() => handleManualSelect(d.id)}
                >
                  <span className="entry__district-name">{d.name}</span>
                  <span className="entry__district-desc">{d.desc}</span>
                </button>
              ))}
            </div>

            <button type="button" className="entry__text-link" onClick={goHome}>
              {t('back')}
            </button>
          </main>
        )}

        {step === 'about' && (
          <main id="main-content" className="entry__about">
            <h1 ref={headingRef} tabIndex={-1} className="entry__title">{t('aboutSources')}</h1>
            <p>
              {t('aboutNonpartisan')}
            </p>
            <p>
              {t(COUNTING_ON ? 'privacyLineCounting' : 'privacyLine')}
            </p>
            <h2 className="entry__about-h">{t('mapsAddresses')}</h2>
            <p lang="en">{DISTRICTS_ATTRIBUTION.summary}</p>
            <p>{t('lastChecked', { date: DISTRICTS_ATTRIBUTION.lastCheckedLabel })}</p>
            <h2 className="entry__about-h">{t('ballotData')}</h2>
            <p>
              {t('candidatesMeasures', { sources: DATA_PROVENANCE.sources.join('; ') })}{' '}
              {t('lastVerified', { date: DATA_PROVENANCE.lastVerifiedLabel })}
            </p>
            <p className="entry__about-links">
              <a href={OFFICIAL_SOURCES.ncVoterSearch} target="_blank" rel="noopener noreferrer">
                {t('ncsbeVoterSearch')}
              </a>
              <a href={OFFICIAL_SOURCES.meckBoe} target="_blank" rel="noopener noreferrer">
                {t('meckBoe')}
              </a>
            </p>
            <button type="button" className="entry__text-link" onClick={goHome}>
              {t('back')}
            </button>
          </main>
        )}

        {compactFooter && (
          <footer className="entry__footer">
            <p className="entry__tagline">{t('neverTellYou')}</p>
            <p className="entry__footer-links">
              <button type="button" className="entry__footer-link" onClick={() => go('#/sources')}>
                {t('sources')}
              </button>
              <a
                href={NC_VOTER_SEARCH_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="entry__footer-link"
              >
                {t('confirmWithState')}
              </a>
            </p>
          </footer>
        )}
      </div>

      <style>{`
        .entry {
          min-height: 100vh;
          min-height: 100dvh;
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: var(--space-6) var(--space-5);
          padding-top: max(var(--space-6), env(safe-area-inset-top, 16px));
          padding-bottom: calc(max(var(--space-6), env(safe-area-inset-bottom, 16px)) + var(--keyboard-inset, 0px));
          padding-left: max(var(--space-5), env(safe-area-inset-left, 0px));
          padding-right: max(var(--space-5), env(safe-area-inset-right, 0px));
          background: var(--color-bg);
        }

        .entry__container {
          width: 100%;
          max-width: 400px;
          display: flex;
          flex-direction: column;
          flex: 1;
          min-height: 0;
        }

        .entry__header {
          position: relative;
          display: flex;
          flex-direction: column;
          gap: var(--space-3);
          margin-bottom: var(--space-5);
        }

        .entry--home {
          padding-top: 0;
        }

        /* Full width on a phone, a framed print on anything wider. */
        .entry__poster {
          margin: 0 calc(-1 * max(var(--space-5), env(safe-area-inset-right, 0px))) var(--space-2) calc(-1 * max(var(--space-5), env(safe-area-inset-left, 0px)));
          height: clamp(240px, 42vh, 372px);
          border-bottom: 3px solid var(--color-outline);
          background: #f4ce72;
          overflow: hidden;
        }

        .entry__poster img {
          display: block;
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: 50% 100%;
        }

        .entry__brand {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          display: flex;
          align-items: center;
          gap: var(--space-3);
          padding: var(--space-2) 0;
          padding-top: max(var(--space-2), env(safe-area-inset-top, 0px));
        }

        .entry__wordmark {
          font-family: var(--font-display);
          font-size: 2.75rem;
          line-height: 1;
          color: var(--color-heading);
        }

        .entry__aside {
          font-family: var(--font-hand);
          font-size: 1.6rem;
          line-height: 1.15;
          color: var(--color-brand);
          margin: 0;
        }

        .entry__badge {
          font-size: var(--text-sm);
          font-weight: 600;
        }

        .entry__lang-note {
          margin-top: var(--space-2);
          font-size: var(--text-sm);
          color: var(--color-text-secondary);
        }

        .entry__lang {
          margin-left: auto;
          font-size: var(--text-xs);
          font-weight: 700;
          color: var(--color-text-primary);
          min-height: var(--tap-target-min);
          padding: 0 var(--space-2);
          text-decoration: underline;
        }

        .entry__title.entry__title--hero {
          font-size: clamp(2.1rem, 10.6vw, 2.75rem);
          word-spacing: 0.04em;
          line-height: 1;
          text-align: left;
        }

        .entry__lede {
          font-size: var(--text-base);
          line-height: var(--leading-normal);
          color: var(--color-text-secondary);
        }

        .entry__election {
          margin-top: var(--space-6);
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
        }

        .entry__election-place {
          font-size: var(--text-xs);
          font-weight: 700;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--color-text-secondary);
        }

        .entry__election-card {
          display: flex;
          flex-direction: column;
          gap: 2px;
          padding: var(--space-4);
          background: var(--color-surface);
          border-radius: var(--radius-lg);
          border: var(--outline);
        }

        .entry__election-name {
          font-weight: 700;
        }

        .entry__election-date {
          font-size: var(--text-sm);
          color: var(--color-text-secondary);
        }

        .entry__election-card .entry__passed {
          text-align: left;
          margin-top: var(--space-2);
        }

        .entry__title {
          font-size: var(--text-2xl);
          font-weight: 700;
          color: var(--color-heading);
          margin: 0;
          letter-spacing: 0.01em;
          text-align: center;
        }

        .entry__date {
          font-size: var(--text-sm);
          color: var(--color-text-tertiary);
          margin: var(--space-2) 0 0;
        }

        .entry__passed {
          font-size: var(--text-sm);
          color: var(--color-text-secondary);
          text-align: center;
          line-height: var(--leading-snug);
          margin: var(--space-3) 0 0;
        }

        .entry__search-wrap {
          position: relative;
          scroll-margin-bottom: 24px;
        }

        .entry__search {
          display: flex;
          align-items: center;
          gap: var(--space-1);
          background: var(--color-surface-elevated);
          border: 2.5px solid var(--color-outline);
          border-radius: var(--radius-xl);
          box-shadow: var(--shadow-press);
          padding: 4px;
          min-height: 58px;
        }

        .entry__search:focus-within {
          outline: 3px solid var(--color-focus);
          outline-offset: 2px;
        }

        .entry__icon-btn {
          width: var(--tap-target-min);
          height: var(--tap-target-min);
          border-radius: var(--radius-md);
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--color-accent);
          flex-shrink: 0;
        }

        .entry__icon-btn:hover:not(:disabled) {
          background: var(--color-accent-light);
        }

        .entry__icon-btn--go {
          background: var(--color-brand);
          color: var(--color-text-inverse);
        }

        .entry__icon-btn--go:hover:not(:disabled) {
          background: var(--color-brand-dark);
          color: var(--color-text-inverse);
        }

        .entry__icon-btn:disabled,
        .entry__icon-btn[aria-disabled='true'] {
          opacity: 0.45;
        }

        .entry__search input.entry__input {
          flex: 1;
          min-width: 0;
          border: none;
          box-shadow: none;
          background: transparent;
          border-radius: 0;
          min-height: var(--tap-target-min);
          padding: var(--space-2) var(--space-1);
          font-size: 16px;
        }

        .entry__search input.entry__input:focus,
        .entry__search input.entry__input:focus-visible {
          outline: none;
          box-shadow: none;
          border: none;
        }

        .entry__suggest[hidden] {
          display: none;
        }

        .entry__suggest {
          position: absolute;
          left: 0;
          right: 0;
          top: calc(100% + 6px);
          z-index: 20;
          margin: 0;
          padding: var(--space-1);
          list-style: none;
          background: var(--color-surface);
          border-radius: var(--radius-lg);
          box-shadow: var(--shadow-md);
          max-height: 220px;
          overflow: auto;
          border: var(--outline);
        }

        .entry__suggest-item {
          display: block;
          width: 100%;
          text-align: left;
          padding: var(--space-3) var(--space-4);
          min-height: var(--tap-target-min);
          border-radius: var(--radius-md);
          font-size: var(--text-sm);
          color: var(--color-text-primary);
        }

        .entry__suggest-item:hover,
        .entry__suggest-item.is-active {
          background: var(--color-accent-light);
        }

        .entry__privacy {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: var(--space-2);
          margin: var(--space-4) 0 0;
          font-size: var(--text-xs);
          color: var(--color-text-tertiary);
        }

        .entry__privacy svg {
          flex-shrink: 0;
        }

        .entry__text-link {
          display: block;
          width: 100%;
          margin-top: var(--space-4);
          min-height: var(--tap-target-min);
          font-size: var(--text-sm);
          font-weight: 500;
          color: var(--color-accent);
          text-align: center;
        }

        .entry__text-link:hover:not(:disabled) {
          text-decoration: underline;
        }

        .entry__text-link:disabled {
          opacity: 0.5;
        }

        .entry__error {
          margin-top: var(--space-4);
          padding: var(--space-3) var(--space-4);
          background: var(--color-warning-light);
          color: var(--color-text-primary);
          border-radius: var(--radius-md);
          font-size: var(--text-sm);
          line-height: var(--leading-snug);
        }

        .entry__result,
        .entry__districts,
        .entry__about {
          display: flex;
          flex-direction: column;
          gap: var(--space-4);
        }

        .entry__result-address {
          font-size: var(--text-sm);
          color: var(--color-text-secondary);
          margin: 0;
          text-align: center;
        }

        .entry__district-help {
          font-size: var(--text-sm);
          color: var(--color-text-secondary);
          margin: 0;
          text-align: center;
        }

        .entry__city {
          border-radius: var(--radius-lg);
          padding: var(--space-4);
          background: var(--color-surface);
          border: var(--outline);
        }

        .entry__city-legend {
          font-size: var(--text-sm);
          font-weight: 600;
          color: var(--color-text-primary);
          padding: 0 var(--space-1);
        }

        .entry__city-option {
          display: flex;
          align-items: center;
          gap: var(--space-3);
          min-height: var(--tap-target-min);
          margin-bottom: 0;
          font-weight: var(--font-normal);
          font-size: var(--text-sm);
          color: var(--color-text-secondary);
          cursor: pointer;
        }

        .entry__city-option input {
          width: 18px;
          height: 18px;
          accent-color: var(--color-accent);
        }

        .entry__district-list {
          display: flex;
          flex-direction: column;
          gap: var(--space-3);
        }

        .entry__district-option {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          padding: var(--space-4) var(--space-5);
          background: var(--color-surface);
          border-radius: var(--radius-lg);
          cursor: pointer;
          text-align: left;
          min-height: var(--tap-target-min);
          border: var(--outline);
        }

        .entry__district-option:hover {
          border-color: var(--color-accent);
          background: var(--color-accent-light);
        }

        .entry__district-name {
          font-size: var(--text-lg);
          font-weight: 600;
          color: var(--color-text-primary);
        }

        .entry__district-desc {
          font-size: var(--text-sm);
          color: var(--color-text-secondary);
          margin-top: var(--space-1);
        }

        .entry__about p {
          font-size: var(--text-sm);
          color: var(--color-text-secondary);
          line-height: var(--leading-relaxed);
          margin: 0;
        }

        .entry__about-h {
          font-size: 1.5rem;
          color: var(--color-heading);
          margin: var(--space-2) 0 0;
        }

        .entry__about-links {
          display: flex;
          gap: var(--space-4);
          justify-content: center;
          flex-wrap: wrap;
        }

        .entry__footer {
          margin-top: auto;
          padding-top: var(--space-8);
          text-align: center;
        }

        .entry__tagline {
          font-size: var(--text-xs);
          color: var(--color-text-tertiary);
          margin: 0 0 var(--space-3);
        }

        .entry__footer-links {
          display: flex;
          gap: var(--space-5);
          justify-content: center;
          align-items: center;
          margin: 0;
        }

        .entry__footer-link {
          font-size: var(--text-sm);
          font-weight: 500;
          color: var(--color-accent);
          min-height: var(--tap-target-min);
          display: inline-flex;
          align-items: center;
        }

        .entry__footer-link:hover {
          text-decoration: underline;
        }

        .visually-hidden {
          position: absolute;
          width: 1px;
          height: 1px;
          padding: 0;
          margin: -1px;
          overflow: hidden;
          clip: rect(0, 0, 0, 0);
          white-space: nowrap;
          border: 0;
        }

        @media (min-width: 441px) {
          .entry--home {
            padding-top: max(var(--space-6), env(safe-area-inset-top, 0px));
          }

          .entry__poster {
            margin: 0 0 var(--space-2);
            border: 3px solid var(--color-outline);
            border-radius: var(--radius-xl);
            box-shadow: var(--shadow-lg);
          }

          .entry__brand {
            padding: var(--space-2) var(--space-4);
          }
        }

        @media (min-width: 768px) {
          .entry {
            padding: var(--space-10) var(--space-8);
            justify-content: center;
          }

          .entry__container {
            max-width: 440px;
          }

          .entry__title {
            font-size: var(--text-3xl);
          }
        }
      `}</style>
    </div>
  );
}

function PinIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}
