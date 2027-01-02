import { useState, type ReactNode, type RefObject } from 'react';
import type { StopDef } from '../data/stops';
import { t } from '../i18n';
import Badge from './Badge';
import { CheckMark } from './BallotMap';
import { neighbor } from '../utils/neighbors';
import cheer from '../assets/city/guide-cheer.svg';
import streets from '../assets/city/streets.svg';

interface Props {
  stop: StopDef;
  title: string;
  /** The title is an office name from the ballot, which stays in English. */
  titleLang?: string;
  place: string;
  headingRef: RefObject<HTMLHeadingElement>;
  /** What the office does, from the sourced explainers. */
  about: ReactNode;
  /** The candidates, or the list of races and questions here. */
  children: ReactNode;
  allDecided: boolean;
  onBack: () => void;
  onFinish: (visit: 'done' | 'flagged') => void;
}

/** One stop: what the job does, a quick question with no score, then who is running. */
export default function StopScreen({ stop, title, titleLang, place, headingRef, about, children, allDecided, onBack, onFinish }: Props) {
  const [picked, setPicked] = useState<number | null>(null);
  const answer = picked === null ? null : stop.quiz.answers[picked];
  return (
    <div className="visit">
      <header className="visit__bar">
        <button type="button" className="visit__back" onClick={onBack}>
          <span aria-hidden="true">‹</span> {t('backToMap')}
        </button>
        <span>{place}</span>
      </header>
      <main>
        <div className="visit__band" style={{ backgroundImage: `url("${streets}")` }}><img src={stop.art} alt="" /></div>
        <section className="visit__part">
          <h1 ref={headingRef} tabIndex={-1} lang={titleLang}>{title}</h1>
          <p className="visit__hire">{stop.hire}</p>
          <h2>{stop.officeId ? t('whatJobDoes') : t('whatsHere')}</h2>
          {about}
        </section>
        <section className="visit__quiz" aria-labelledby="quiz-title">
          <div className="visit__part">
            <p className="visit__kicker">{t('quickQuestion')}</p>
            <h2 id="quiz-title" lang="en">{stop.quiz.question}</h2>
            <div className="visit__answers" lang="en">
              {stop.quiz.answers.map((a, i) => (
                <button
                  key={a.text}
                  type="button"
                  className={`visit__answer${a.right ? ' visit__answer--right' : ''}`}
                  aria-pressed={picked === i}
                  onClick={() => setPicked(i)}
                >
                  {a.text}
                  {picked === i && a.right && <CheckMark />}
                </button>
              ))}
            </div>
            <p className="visit__reply" role="status" lang={answer ? 'en' : undefined}>{answer ? answer.reply : t('noScore')}</p>
          </div>
        </section>
        <section className="visit__part">
          {children}
          <div className="visit__end">
            <button type="button" className="btn btn--primary btn--full" onClick={() => onFinish('done')}>{t('finishStop')}</button>
            {!allDecided && (
              <>
                <button type="button" className="btn btn--secondary btn--full" onClick={() => onFinish('flagged')}>{t('flagStop')}</button>
                <p>{t('bothCount')}</p>
              </>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

/** The building fills with color and the badge is theirs, decided or not. */
export function StopEarned({
  stop,
  n,
  left,
  headingRef,
  nextName,
  onNext,
  onMap,
}: {
  stop: StopDef;
  n: number;
  left: number;
  headingRef: RefObject<HTMLHeadingElement>;
  nextName: string | null;
  onNext: () => void;
  onMap: () => void;
}) {
  return (
    <main className="earned" style={{ backgroundImage: `url("${streets}")` }}>
      <div className="earned__art">
        <img src={stop.art} alt="" />
        <div className="earned__neighbors">{[0, 1, 2].map((i) => <img key={i} src={neighbor((n - 1) * 3 + i)} alt="" />)}</div>
        <img className="earned__guide" src={cheer} alt="" />
        <Badge top={stop.badge} bottom={stop.name} art={stop.art} />
      </div>
      <div className="earned__card">
        <div>
          <p className="earned__script">{t('stopOnMap', { n })}</p>
          <h1 ref={headingRef} tabIndex={-1}>{t('badgeEarned')}</h1>
          <p>
            {t('badgeEither')}{' '}
            {left === 0 ? t('noStopsLeft') : left === 1 ? t('oneStopLeft') : t('stopsLeft', { n: left })}
          </p>
        </div>
        <div className="earned__actions">
          <button type="button" className="btn btn--primary btn--full" onClick={onNext}>
            {nextName ? t('nextStop', { stop: nextName }) : t('endOfRoadButton')}
          </button>
          <button type="button" className="btn btn--secondary btn--full" onClick={onMap}>{t('backToTheMap')}</button>
        </div>
      </div>
    </main>
  );
}
