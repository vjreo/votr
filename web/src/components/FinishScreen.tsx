import { useState, type RefObject } from 'react';
import type { MapStop } from './BallotMap';
import Badge from './Badge';
import { packPosters } from '../utils/mapLayout';
import { drawMapImage, shareMapImage } from '../utils/mapImage';
import { DEADLINES, ELECTION, electionPassedNote, formatDate, formatShortDate } from '../data/ballot';
import { t } from '../i18n';
import polls from '../assets/map/polling-place.webp';

interface Props {
  stops: MapStop[];
  countyName: string;
  headingRef: RefObject<HTMLHeadingElement>;
  onBack: () => void;
  onOpen: (id: string) => void;
  onPlan: () => void;
}

/** The end of the road: every poster in one frame, and when to vote. Never who the voter picked. */
export default function FinishScreen({ stops, countyName, headingRef, onBack, onOpen, onPlan }: Props) {
  const [note, setNote] = useState('');
  const visited = stops.filter((s) => s.state !== 'open');
  const flagged = stops.filter((s) => s.state === 'flagged');
  const left = stops.length - visited.length;
  const { tiles } = packPosters(stops, 'polls');
  const year = ELECTION.date.slice(0, 4);
  const early = (name: string) => DEADLINES.find((d) => d.name === name);
  const from = early('Early Voting Begins');
  const to = early('Early Voting Ends');
  const passed = electionPassedNote();

  const share = async () => {
    try {
      const blob = await drawMapImage(
        tiles.map((tile) => {
          const stop = stops.find((s) => s.id === tile.id);
          return { ...tile, src: stop?.poster ?? polls, faded: stop?.state === 'open' };
        }),
        countyName,
        year,
      );
      setNote((await shareMapImage(blob)) === 'saved' ? t('mapSaved') : '');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') setNote(t('mapShareFailed'));
    }
  };

  return (
    <div className="finish">
      <main className="finish__in">
        <button type="button" className="finish__back" onClick={onBack}><span aria-hidden="true">‹</span> {t('backToTheMap')}</button>
        <div className="finish__head">
          <p className="finish__script">{t('endOfRoad')}</p>
          <h1 ref={headingRef} tabIndex={-1}>{left === 0 ? t(passed ? 'mapComplete' : 'readyForPolls') : left === 1 ? t('oneToGo') : t('manyToGo', { n: left })}</h1>
          <p>
            {t('stopsVisited', { n: visited.length, total: stops.length })}
            {flagged.length > 0 && ` · ${t('stopsFlagged', { n: flagged.length })}`}
          </p>
        </div>
        <figure className="finish__frame" aria-label={t('finishedMapLabel', { n: visited.length, total: stops.length })}>
          <div className="finish__print">
            <div className="finish__name"><span>{countyName}</span><span>{year}</span></div>
            <div className="finish__grid">
              {tiles.map((tile) => {
                const stop = stops.find((s) => s.id === tile.id);
                return (
                  <div
                    key={tile.id}
                    className={`finish__cell${stop?.state === 'open' ? ' finish__cell--faded' : ''}${tile.span === 3 ? ' finish__cell--row' : ''}`}
                    style={{ gridColumn: `${tile.col + 1} / span ${tile.span}`, gridRow: tile.row + 1 }}
                  >
                    <img src={stop?.poster ?? polls} alt="" data-wide={tile.span > 1 ? '' : undefined} />
                  </div>
                );
              })}
            </div>
          </div>
          {left === 0 && <Badge top={t('badgeReady')} bottom={t('badgePolls')} art={polls} />}
        </figure>
        <div className="finish__buttons">
          <button type="button" className="btn btn--secondary" onClick={() => window.print()}>{t('printMap')}</button>
          <button type="button" className="btn btn--secondary" onClick={share}>{t('shareMap')}</button>
        </div>
        <p className="finish__note">{t('mapShows')}</p>
        <p className="finish__note" role="status">{note}</p>
        <section className="finish__vote" aria-labelledby="vote-title">
          <h2 id="vote-title">{passed ? t('electionDates') : t('nowGoVote')}</h2>
          {passed && <p>{passed}</p>}
          <dl>
            {from && to && <div><dt>{t('earlyVoting')}</dt><dd>{formatShortDate(from.date)} – {formatShortDate(to.date)}</dd></div>}
            <div><dt>{t('electionDayLabel')}</dt><dd>{formatDate(ELECTION.date)}, {ELECTION.pollHours}</dd></div>
            <div><dt>{t('bringLabel')}</dt><dd>{t('bringIdShort')}</dd></div>
            {flagged.length > 0 && (
              <div>
                <dt>{t('flaggedLabel')}</dt>
                <dd>{flagged.map((s, i) => <span key={s.id}>{i > 0 && ', '}<button type="button" onClick={() => onOpen(s.id)}>{s.name}</button></span>)}</dd>
              </div>
            )}
          </dl>
          <button type="button" className="btn btn--primary btn--full" onClick={onPlan}>{t('openMyPlan')}</button>
        </section>
      </main>
    </div>
  );
}
