import { useLayoutEffect, useRef, useState } from 'react';
import type { Candidate } from '../data/ballot';
import type { CandidatePick } from '../utils/storage';
import { t } from '../i18n';

interface Props {
  office: string;
  /** Already in neutral (alphabetical) order. */
  candidates: Candidate[];
  picks: CandidatePick[];
  onBack: () => void;
  onOpenCandidate: (candidate: Candidate) => void;
}

export interface CompareIssue {
  id: string;
  name: string;
}

/** Every issue any candidate in the race has a position on, in first-seen order. */
export function issuesFor(candidates: Candidate[]): CompareIssue[] {
  const seen = new Map<string, string>();
  for (const c of candidates) {
    for (const p of c.positions) {
      if (!seen.has(p.issueId)) seen.set(p.issueId, p.issueName);
    }
  }
  return [...seen].map(([id, name]) => ({ id, name }));
}

/** A race can be compared when two or more candidates run and at least one has a position. */
export function canCompare(candidates: Candidate[]): boolean {
  return candidates.length >= 2 && issuesFor(candidates).length > 0;
}

function sourceTitle(candidate: Candidate, url: string): string {
  return candidate.sources.find((s) => s.url === url)?.title ?? t('sourceWord');
}

const LEANING_LABEL: Record<CandidatePick['leaning'], string> = {
  likely: t('likelyYes'),
  considering: t('leanDeciding'),
  unlikely: t('leanProbablyNot'),
};

export default function CompareView({ office, candidates, picks, onBack, onOpenCandidate }: Props) {
  const issues = issuesFor(candidates);
  const [issueId, setIssueId] = useState(issues[0]?.id ?? '');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useLayoutEffect(() => {
    headingRef.current?.focus();
  }, []);

  const active = issues.find((i) => i.id === issueId) ?? issues[0];

  const onTabKey = (e: React.KeyboardEvent, index: number) => {
    let next = -1;
    if (e.key === 'ArrowRight') next = (index + 1) % issues.length;
    else if (e.key === 'ArrowLeft') next = (index - 1 + issues.length) % issues.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = issues.length - 1;
    if (next < 0) return;
    e.preventDefault();
    setIssueId(issues[next].id);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="compare">
      <header className="compare__header">
        <button type="button" className="compare__back" onClick={onBack}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="15 18 9 12 15 6" />
          </svg>
          {t('backTo', { office })}
        </button>
        <h1 ref={headingRef} tabIndex={-1} className="compare__title" lang="en">{office}</h1>
        <p className="compare__sub">
          {t('alphabetical')}
        </p>
      </header>

      <main className="compare__content">
        {issues.length > 1 && (
          <div className="compare__tabs" role="tablist" aria-label={t('issue')}>
            {issues.map((issue, i) => {
              const selected = issue.id === active?.id;
              return (
                <button
                  key={issue.id}
                  ref={(el) => { tabRefs.current[i] = el; }}
                  type="button"
                  role="tab"
                  lang="en"
                  id={`compare-tab-${issue.id}`}
                  aria-selected={selected}
                  aria-controls="compare-panel"
                  tabIndex={selected ? 0 : -1}
                  className={`compare__tab${selected ? ' compare__tab--selected' : ''}`}
                  onClick={() => setIssueId(issue.id)}
                  onKeyDown={(e) => onTabKey(e, i)}
                >
                  {issue.name}
                </button>
              );
            })}
          </div>
        )}

        <section
          id="compare-panel"
          className="compare__panel"
          {...(issues.length > 1
            ? { role: 'tabpanel', 'aria-labelledby': `compare-tab-${active?.id}` }
            : { 'aria-label': active?.name })}
        >
          {issues.length === 1 && <h2 className="compare__issue" lang="en">{active?.name}</h2>}
          {candidates.map((c) => {
            const position = c.positions.find((p) => p.issueId === active?.id);
            const pick = picks.find((p) => p.candidateId === c.id);
            return (
              <article key={c.id} className="compare__card" aria-label={c.name}>
                <div className="compare__card-top">
                  <button type="button" className="compare__name" onClick={() => onOpenCandidate(c)}>
                    {c.name}
                  </button>
                  <span className="compare__party" lang="en">{c.party}</span>
                </div>
                {position ? (
                  <>
                    <p className="compare__stance" lang="en">{position.stance}</p>
                    {position.source && (
                      <p className="compare__source">
                        {t('sourceColon')}{' '}
                        <a lang="en" href={position.source} target="_blank" rel="noopener noreferrer">
                          {sourceTitle(c, position.source)}
                        </a>
                      </p>
                    )}
                  </>
                ) : (
                  <p className="compare__none">{t('noStatement')}</p>
                )}
                {pick && <p className="compare__pick">{t('yourLeaning')} {LEANING_LABEL[pick.leaning]}</p>}
              </article>
            );
          })}
        </section>

        <p className="compare__note">
          {t('noStatementRule')}
        </p>
      </main>

      <style>{`
        .compare {
          min-height: 100vh;
          min-height: 100dvh;
          background: var(--color-bg);
          padding: var(--space-4) var(--space-5) var(--space-10);
          padding-top: max(var(--space-4), env(safe-area-inset-top, 0px));
        }
        .compare__header, .compare__content {
          max-width: var(--content-width-md);
          margin: 0 auto;
        }
        .compare__back {
          display: inline-flex;
          align-items: center;
          gap: var(--space-1);
          min-height: var(--tap-target-min);
          color: var(--color-accent);
          font-weight: 600;
          font-size: var(--text-sm);
        }
        .compare__title {
          font-size: var(--text-3xl);
          line-height: 1.1;
          margin-top: var(--space-2);
        }
        .compare__title:focus { outline: none; }
        .compare__title:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 4px; }
        .compare__sub {
          color: var(--color-text-secondary);
          font-size: var(--text-sm);
          margin-top: var(--space-1);
        }
        .compare__content {
          display: flex;
          flex-direction: column;
          gap: var(--space-4);
          margin-top: var(--space-5);
        }
        .compare__tabs {
          display: flex;
          gap: var(--space-1);
          padding: var(--space-1);
          background: var(--color-surface-subtle);
          border-radius: var(--radius-md);
          overflow-x: auto;
        }
        .compare__tab {
          flex: 1 0 auto;
          min-height: 40px;
          padding: 0 var(--space-4);
          border-radius: 8px;
          font-size: var(--text-sm);
          font-weight: 600;
          color: var(--color-text-secondary);
          white-space: nowrap;
        }
        .compare__tab--selected {
          background: var(--color-surface);
          color: var(--color-text-primary);
          font-weight: 700;
          box-shadow: var(--shadow-sm);
        }
        .compare__panel {
          display: flex;
          flex-direction: column;
          gap: var(--space-3);
        }
        .compare__issue {
          font-size: var(--text-lg);
        }
        .compare__card {
          background: var(--color-surface);
          border: 1px solid var(--color-border-light);
          border-radius: var(--radius-lg);
          padding: var(--space-4);
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
        }
        .compare__card-top {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: var(--space-3);
        }
        .compare__name {
          font-weight: 700;
          font-size: var(--text-base);
          color: var(--color-text-primary);
          text-align: left;
          text-decoration: underline;
          text-decoration-color: var(--color-border);
          text-underline-offset: 3px;
          min-height: 32px;
        }
        .compare__name:hover { text-decoration-color: var(--color-accent); }
        .compare__party {
          font-size: var(--text-xs);
          color: var(--color-text-secondary);
          white-space: nowrap;
        }
        .compare__stance {
          font-size: var(--text-sm);
          line-height: var(--leading-normal);
        }
        .compare__none {
          font-size: var(--text-sm);
          color: var(--color-text-secondary);
          font-style: italic;
        }
        .compare__source, .compare__pick {
          font-size: var(--text-xs);
          color: var(--color-text-secondary);
        }
        .compare__source a { color: var(--color-accent); }
        .compare__note {
          font-size: var(--text-sm);
          color: var(--color-text-secondary);
          background: var(--color-accent-light);
          border-radius: var(--radius-md);
          padding: var(--space-3) var(--space-4);
        }
      `}</style>
    </div>
  );
}
