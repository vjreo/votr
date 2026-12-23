import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { ISSUES } from '../data/issues';
import './IssueSwipe.css';
import { t } from '../i18n';

interface Props {
  /** Issues kept last time, shown as already chosen when editing. */
  initial: string[] | null;
  onDone: (issues: string[]) => void;
  /** Focus the heading on arrival, when the voter came from another step. */
  takeFocus?: boolean;
}

const SWIPE_PX = 90;
const TONES = ['brand', 'midnight', 'mint', 'paper', 'peach'] as const;

/**
 * Issues-first start: one topic at a time, keep it or skip it.
 * Topics only, never positions. Picks stay on this device.
 */
export default function IssueSwipe({ initial, onDone, takeFocus = false }: Props) {
  const [index, setIndex] = useState(0);
  const [kept, setKept] = useState<string[]>([]);
  const [dragX, setDragX] = useState(0);
  const start = useRef<number | null>(null);

  const done = index >= ISSUES.length;
  const issue = ISSUES[Math.min(index, ISSUES.length - 1)];
  const tone = TONES[index % TONES.length];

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

  const keptNames = ISSUES.filter((i) => kept.includes(i.id)).map((i) => i.name);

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
                className={`issues__card issues__card--${tone}`}
                style={{ transform: `translateX(${dragX}px) rotate(${dragX / 18}deg)` }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              >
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
            <div className="issues__summary">
              <h1 ref={headingRef} tabIndex={-1} className="issues__summary-title">
                {keptNames.length === 0
                  ? t('nothingKept')
                  : keptNames.length === 1
                    ? t('youKeptOne')
                    : t('youKeptMany', { n: keptNames.length })}
              </h1>
              <p className="issues__summary-list">
                {keptNames.length ? keptNames.join(' · ') : t('wholeBallotOrder')}
              </p>
              <button type="button" className="issues__btn issues__btn--go" onClick={() => onDone(kept)}>
                {keptNames.length ? t('seeBallotSorted') : t('seeBallot')}
              </button>
              <button
                type="button"
                className="issues__restart"
                onClick={() => {
                  setKept([]);
                  setIndex(0);
                }}
              >
                {t('startOver')}
              </button>
            </div>
          </main>
        )}

        <p className="issues__privacy">
          {t('issuesPrivate')}
        </p>
      </div>
    </div>
  );
}
