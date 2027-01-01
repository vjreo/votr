import { useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { ISSUES } from '../data/issues';
import './IssueSwipe.css';
import { t } from '../i18n';
import type { UserLocation } from '../utils/storage';
import { ELECTION, formatDate } from '../data/ballot';
import { issuesAtStop, stopsForLocation } from '../data/stops';
import { districtRowsFor } from './DistrictRows';
import foldedMap from '../assets/map/folded-map.webp';
import './BallotMap.css';
import housing from '../assets/posters/housing.webp';
import taxes from '../assets/posters/taxes.webp';
import schools from '../assets/posters/schools.webp';
import safety from '../assets/posters/safety.webp';
import gettingAround from '../assets/posters/getting-around.webp';
import courts from '../assets/posters/courts.webp';
import voting from '../assets/posters/voting.webp';

interface Props {
  /** Decides which stops the map unfolds with. */
  location: UserLocation;
  /** Issues kept last time, shown as already chosen when editing. */
  initial: string[] | null;
  onDone: (issues: string[]) => void;
  /** Focus the heading on arrival, when the voter came from another step. */
  takeFocus?: boolean;
}

const SWIPE_PX = 90;
/** One poster per topic. Decoration only: the card's name and blurb say it all. */
const POSTERS: Record<string, string> = {
  housing,
  taxes,
  schools,
  safety,
  'getting-around': gettingAround,
  courts,
  voting,
};

/**
 * Issues-first start: one topic at a time, keep it or skip it.
 * Topics only, never positions. Picks stay on this device.
 */
export default function IssueSwipe({ location, initial, onDone, takeFocus = false }: Props) {
  const [index, setIndex] = useState(0);
  const [kept, setKept] = useState<string[]>([]);
  const [dragX, setDragX] = useState(0);
  const start = useRef<number | null>(null);

  const done = index >= ISSUES.length;
  const issue = ISSUES[Math.min(index, ISSUES.length - 1)];

  const headingRef = useRef<HTMLHeadingElement>(null);
  const wasDone = useRef(done);
  useLayoutEffect(() => {
    if (takeFocus) headingRef.current?.focus({ preventScroll: true });
  }, [takeFocus]);
  // The answer buttons go away with the last card, and come back on Start over.
  useLayoutEffect(() => {
    if (wasDone.current === done) return;
    wasDone.current = done;
    headingRef.current?.focus({ preventScroll: true });
  }, [done]);

  const answer = (keep: boolean) => {
    if (done) return;
    setKept((k) => (keep ? [...k, issue.id] : k));
    setIndex((i) => i + 1);
    setDragX(0);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    start.current = e.clientX;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (start.current === null) return;
    setDragX(e.clientX - start.current);
  };
  const onPointerUp = () => {
    if (start.current === null) return;
    start.current = null;
    if (dragX > SWIPE_PX) answer(true);
    else if (dragX < -SWIPE_PX) answer(false);
    else setDragX(0);
  };

  return (
    <div className="issues">
      <div className="issues__container">
        <header className="issues__header">
          <span className="issues__wordmark">VOTR</span>
          <span className="issues__count" aria-hidden="true">
            {done ? t('done') : `${index + 1} / ${ISSUES.length}`}
          </span>
        </header>

        {!done && (
          <main className="issues__main">
            <h1 ref={headingRef} tabIndex={-1} className="issues__title">{t('issuesTitle')}</h1>
            <p className="issues__lede">
              {t('issuesLede')}
            </p>

            <p className="visually-hidden" aria-live="polite">
              {t('issueOf', { n: index + 1, total: ISSUES.length })}: {issue.name}
            </p>

            <div className="issues__deck">
              <div className="issues__card-back" aria-hidden="true" />
              <div
                key={issue.id}
                className="issues__card"
                style={{ transform: `translateX(${dragX}px) rotate(${dragX / 18}deg)` }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              >
                <img className="issues__art" src={POSTERS[issue.id]} alt="" width={720} height={580} draggable={false} />
                <span className="issues__kicker">
                  {t('issueOf', { n: index + 1, total: ISSUES.length })}
                  {initial?.includes(issue.id) ? t('keptLastTime') : ''}
                </span>
                <div>
                  <h2 className="issues__name">{issue.name}</h2>
                  <p className="issues__blurb">{issue.blurb}</p>
                </div>
                <span className="issues__hint" aria-hidden="true">{t('swipeHint')}</span>
              </div>
            </div>

            <div className="issues__actions">
              <button type="button" className="issues__btn issues__btn--skip" onClick={() => answer(false)}>
                {t('notRightNow')}
                <span className="visually-hidden">: {issue.name}</span>
              </button>
              <button type="button" className="issues__btn issues__btn--keep" onClick={() => answer(true)}>
                {t('mattersToMe')}
                <span className="visually-hidden">: {issue.name}</span>
              </button>
            </div>

            <button type="button" className="issues__skip-all" onClick={() => onDone(initial ?? [])}>
              {t('skipShowAll')}
            </button>
          </main>
        )}

        {done && (
          <main className="issues__main">
            <MapReady
              location={location}
              kept={kept}
              headingRef={headingRef}
              onGo={() => onDone(kept)}
              onRestart={() => {
                setKept([]);
                setIndex(0);
              }}
            />
          </main>
        )}

        <p className="issues__privacy">
          {t('issuesPrivate')}
        </p>
      </div>
    </div>
  );
}

/** The map unfolds: how long the road is, and which stops touch what they kept. */
function MapReady({
  location,
  kept,
  headingRef,
  onGo,
  onRestart,
}: {
  location: UserLocation;
  kept: string[];
  headingRef: RefObject<HTMLHeadingElement>;
  onGo: () => void;
  onRestart: () => void;
}) {
  const stops = stopsForLocation(location);
  const total = stops.reduce((n, s) => n + s.items.length, 0);
  const names = ISSUES.filter((i) => kept.includes(i.id)).map((i) => i.name);
  const mine = stops.filter((s) => issuesAtStop(s, s.items.flatMap((i) => i.measureId ?? []), kept).length > 0);
  return (
    <div className="ready">
      <div className="ready__map"><img src={foldedMap} alt="" /></div>
      <div>
        <h1 ref={headingRef} tabIndex={-1}>{t('mapReady')}</h1>
        <p>{t('mapReadyText', { total, stops: stops.length, date: formatDate(ELECTION.date) })}</p>
      </div>
      <button type="button" className="btn btn--primary btn--full" onClick={onGo}>{t('hitTheRoad')}</button>
      {mine.length > 0 ? (
        <section aria-labelledby="ready-mine">
          <h2 id="ready-mine">{mine.length === 1 ? t('oneStopTouches') : t('manyStopsTouch', { n: mine.length })}</h2>
          <p>{names.join(' · ')}</p>
          <ul className="ready__stops">
            {mine.map((s) => <li key={s.id} className={s.wide && 'ready__wide'}><img src={s.poster} alt={s.name} /></li>)}
          </ul>
        </section>
      ) : (
        <p>{names.length ? names.join(' · ') : t('nothingKept')}</p>
      )}
      <p>{t('restOfStops')}</p>
      <p className="ready__districts">
        {districtRowsFor(location).map((r) => `${r.label}: ${r.value}`).join(' · ')}
      </p>
      <button type="button" className="issues__restart" onClick={onRestart}>{t('changeMyIssues')}</button>
    </div>
  );
}
