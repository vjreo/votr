import { useRef, useState, type PointerEvent } from 'react';
import { ISSUES } from '../data/issues';
import './IssueSwipe.css';

interface Props {
  /** Issues kept last time, shown as already chosen when editing. */
  initial: string[] | null;
  onDone: (issues: string[]) => void;
}

const SWIPE_PX = 90;
const TONES = ['brand', 'midnight', 'mint', 'paper', 'peach'] as const;

/**
 * Issues-first start: one topic at a time, keep it or skip it.
 * Topics only, never positions. Picks stay on this device.
 */
export default function IssueSwipe({ initial, onDone }: Props) {
  const [index, setIndex] = useState(0);
  const [kept, setKept] = useState<string[]>([]);
  const [dragX, setDragX] = useState(0);
  const start = useRef<number | null>(null);

  const done = index >= ISSUES.length;
  const issue = ISSUES[Math.min(index, ISSUES.length - 1)];
  const tone = TONES[index % TONES.length];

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
            {done ? 'Done' : `${index + 1} / ${ISSUES.length}`}
          </span>
        </header>

        {!done && (
          <main className="issues__main">
            <h1 className="issues__title">What matters to you this election?</h1>
            <p className="issues__lede">
              No right answers. Keep what you care about, skip the rest, and we’ll sort your ballot around it.
            </p>

            <p className="visually-hidden" aria-live="polite">
              Issue {index + 1} of {ISSUES.length}: {issue.name}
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
                  Issue {index + 1} of {ISSUES.length}
                  {initial?.includes(issue.id) ? ' · kept last time' : ''}
                </span>
                <div>
                  <h2 className="issues__name">{issue.name}</h2>
                  <p className="issues__blurb">{issue.blurb}</p>
                </div>
                <span className="issues__hint" aria-hidden="true">Swipe right to keep, left to skip</span>
              </div>
            </div>

            <div className="issues__actions">
              <button type="button" className="issues__btn issues__btn--skip" onClick={() => answer(false)}>
                Not right now
                <span className="visually-hidden">: {issue.name}</span>
              </button>
              <button type="button" className="issues__btn issues__btn--keep" onClick={() => answer(true)}>
                Matters to me
                <span className="visually-hidden">: {issue.name}</span>
              </button>
            </div>

            <button type="button" className="issues__skip-all" onClick={() => onDone(initial ?? [])}>
              Skip, just show my whole ballot
            </button>
          </main>
        )}

        {done && (
          <main className="issues__main">
            <div className="issues__summary" role="status">
              <h1 className="issues__summary-title">
                {keptNames.length === 0
                  ? 'Nothing kept. Totally fine.'
                  : `You kept ${keptNames.length === 1 ? '1 issue' : `${keptNames.length} issues`}.`}
              </h1>
              <p className="issues__summary-list">
                {keptNames.length ? keptNames.join(' · ') : 'You’ll see your whole ballot, in ballot order.'}
              </p>
              <button type="button" className="issues__btn issues__btn--go" onClick={() => onDone(kept)}>
                {keptNames.length ? 'See your ballot, sorted' : 'See your ballot'}
              </button>
              <button
                type="button"
                className="issues__restart"
                onClick={() => {
                  setKept([]);
                  setIndex(0);
                }}
              >
                Start over
              </button>
            </div>
          </main>
        )}

        <p className="issues__privacy">
          Your picks stay on this device. We never use them to suggest a candidate.
        </p>
      </div>
    </div>
  );
}
