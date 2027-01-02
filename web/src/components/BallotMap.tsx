import type { ReactNode, RefObject } from 'react';
import type { Region, Stop, StopState } from '../data/stops';
import { carSpot, layoutMap, MAP_WIDTH, roadLegs } from '../utils/mapLayout';
import { t, type StringKey } from '../i18n';
import streets from '../assets/city/streets.svg';
import guide from '../assets/city/guide-car.svg';
import polls from '../assets/city/polls.svg';
import './BallotMap.css';

export const REGION_NAME: Record<Region, StringKey> = {
  city: 'regionCity',
  county: 'regionCounty',
  courts: 'regionCourts',
  state: 'regionState',
  nation: 'regionNation',
};

export interface MapStop extends Stop<unknown> {
  state: StopState;
  /** What is there, e.g. "2 running". */
  meta: string;
  /** The voter's issues this stop touches. */
  touches: string[];
}

interface Props {
  stops: MapStop[];
  titleRef: RefObject<HTMLHeadingElement>;
  subtitle: string;
  onOpen: (id: string) => void;
  onList: () => void;
  onFinish: () => void;
  /** Notices that sit between the title and the map: dates, results, missing races. */
  children?: ReactNode;
}

export const mapStopId = (id: string) => `stop-${id}`;

/** The ballot as a road trip: one building per office, ending at the polls. */
export default function BallotMap({ stops, titleRef, subtitle, onOpen, onList, onFinish, children }: Props) {
  const layout = layoutMap(stops);
  const legs = roadLegs(layout);
  const place = new Map(layout.stops.map((p) => [p.id, p]));
  const next = stops.find((s) => s.state === 'open');
  const visited = stops.filter((s) => s.state !== 'open').length;
  const flagged = stops.filter((s) => s.state === 'flagged').length;
  const open = new Set(stops.filter((s) => s.state === 'open').map((s) => s.id));
  const driven = (to: string) => (to === 'polls' ? !next : !open.has(to));
  const nextPlace = next && place.get(next.id)!;
  const spot = carSpot(nextPlace ? { x: nextPlace.cx, y: nextPlace.cy } : layout.polls);
  const anyIssue = stops.some((s) => s.touches.length > 0);

  return (
    <div className="map">
      <header className="map__header">
        <a href="#map-main" className="skip-link">{t('skipToMap')}</a>
        <div className="map__top">
          <div>
            <h1 ref={titleRef} tabIndex={-1} className="map__title">{t('mapTitle')}</h1>
            <p className="map__subtitle">{subtitle}</p>
          </div>
          <button type="button" id="open-list" className="map__list" onClick={onList}>
            {t('listShort')}<span className="visually-hidden"> {t('listLong')}</span>
          </button>
        </div>
        {children}
        <div>
          <p className="map__count">
            {t('stopsVisited', { n: visited, total: stops.length })}
            {flagged > 0 && ` · ${t('stopsFlagged', { n: flagged })}`}
          </p>
          <div className="map__dots" aria-hidden="true">
            {stops.map((s) => <span key={s.id} className={s.state === 'open' ? '' : 'is-visited'} />)}
          </div>
        </div>
        <button type="button" className="btn btn--primary btn--full" onClick={() => (next ? onOpen(next.id) : onFinish())}>
          {next ? t('nextStop', { stop: next.name }) : t('endOfRoadButton')}
        </button>
        {anyIssue && (
          <p className="map__legend"><IssueSign /> {t('touchesIssue')}</p>
        )}
      </header>

      <main id="map-main" className="map__land" style={{ ['--h' as string]: layout.height, backgroundImage: `url("${streets}")` }}>
        {layout.regions.map((r) => (
          <div key={r.id} className={`map__tint map__tint--${r.id}`} aria-hidden="true" style={{ ['--y' as string]: r.y - 121, ['--rh' as string]: r.height }} />
        ))}
        <svg className="map__road" viewBox={`0 0 ${MAP_WIDTH} ${layout.height}`} aria-hidden="true">
          <path className="map__street" d={legs.map((l) => l.d).join('')} />
          {legs.map((l) => <path key={l.d} d={l.d} className={driven(l.to) ? 'map__leg map__leg--driven' : 'map__leg map__leg--ahead'} />)}
        </svg>

        {layout.regions.map((r) => {
          const here = stops.filter((s) => s.region === r.id);
          return (
            <section key={r.id} aria-labelledby={`region-${r.id}`}>
              <div className="map__sign" style={{ ['--x' as string]: r.x, ['--y' as string]: r.y }}>
                <h2 id={`region-${r.id}`}>{t(REGION_NAME[r.id])}</h2>
                <span>{here.length === 1 ? t('oneStop') : t('manyStops', { n: here.length })}</span>
              </div>
              <ol className="map__stops">
                {here.map((s) => {
                  const p = place.get(s.id)!;
                  const look = s === next ? 'next' : s.state;
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        id={mapStopId(s.id)}
                        className={`stop stop--${look}`}
                        style={{ ['--x' as string]: p.x, ['--y' as string]: p.y, ['--w' as string]: p.w, ['--sh' as string]: p.h }}
                        onClick={() => onOpen(s.id)}
                      >
                        <img className="stop__art" src={s.art} alt="" />
                        <span className="stop__tag">
                          <span className="stop__name">{s.name}</span>{' '}
                          <span className="stop__state">
                          {look === 'done' && <CheckMark />}
                          {look === 'flagged' && <FlagMark />}
                          {look === 'done' ? t('stopDone') : look === 'flagged' ? t('stopUndecided') : look === 'next' ? t('stopNext') : s.meta}
                          </span>
                        </span>
                        {s.touches.length > 0 && (
                          <>
                            <span className="stop__issue"><IssueSign /></span>
                            <span className="visually-hidden">. {t('touches', { list: s.touches.join(', ') })}</span>
                          </>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}

        <div className="map__guide" aria-hidden="true" style={{ ['--x' as string]: spot.x, ['--y' as string]: spot.y }}>
          <img src={guide} alt="" className={spot.flip ? 'is-flipped' : undefined} />
          <span>{t('youAreHere')}</span>
        </div>
        <button type="button" id="stop-polls" className="map__polls" style={{ ['--x' as string]: layout.polls.x, ['--y' as string]: layout.polls.y }} onClick={onFinish}>
          <img src={polls} alt="" />
          <span className="stop__tag"><span className="stop__name">{t('pollsStop')}</span></span>
        </button>
      </main>
    </div>
  );
}

export function CheckMark() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 7.5l3.5 3.5L12 3.5" />
    </svg>
  );
}

export function FlagMark() {
  return (
    <svg aria-hidden="true" width="13" height="14" viewBox="0 0 13 14">
      <path d="M2 1v12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M3 1h9L9.5 4.5 12 8H3z" fill="currentColor" />
    </svg>
  );
}

function IssueSign() {
  return (
    <svg className="issue-sign" aria-hidden="true" width="26" height="26" viewBox="0 0 26 26">
      <path d="M13 1.5L24.5 13 13 24.5 1.5 13z" fill="var(--color-gold)" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M8.5 13h9M14 9.5l3.5 3.5-3.5 3.5" fill="none" stroke="var(--color-text-primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
