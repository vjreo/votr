import type { SharedPlan } from '../utils/sharePlan';

interface Props {
  plan: SharedPlan;
  hasOwnPicks: boolean;
  onLoad: () => void;
  onDismiss: () => void;
}

/** Shown when someone opens a #plan= link. Nothing loads until the voter says so. */
export default function SharedPlanBanner({ plan, hasOwnPicks, onLoad, onDismiss }: Props) {
  const count = plan.picks.candidatePicks.length + plan.picks.measurePicks.length;
  return (
    <div className="shared-plan" role="region" aria-label="Shared voting plan">
      <p className="shared-plan__title">Someone shared a voting plan with you</p>
      <p className="shared-plan__text">
        It has {count} {count === 1 ? 'pick' : 'picks'} for a {plan.location.place ?? 'Mecklenburg'} ballot.
        {hasOwnPicks ? ' Loading it replaces your picks for that ballot on this device.' : ''} It stays on this device.
      </p>
      <div className="shared-plan__actions">
        <button type="button" className="btn btn--primary" onClick={onLoad}>
          Load this plan
        </button>
        <button type="button" className="btn btn--secondary" onClick={onDismiss}>
          No thanks
        </button>
      </div>
      <style>{`
        .shared-plan {
          max-width: var(--content-width-md);
          margin: var(--space-4) var(--space-4) 0;
          padding: var(--space-4);
          border-radius: var(--radius-md);
          background: var(--color-surface);
          border: 2px solid var(--color-accent);
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
        }
        .shared-plan__title { font-weight: 700; }
        .shared-plan__text { font-size: var(--text-sm); color: var(--color-text-secondary); }
        .shared-plan__actions { display: flex; gap: var(--space-2); flex-wrap: wrap; }
        @media (min-width: 720px) { .shared-plan { margin-inline: auto; } }
        @media print { .shared-plan { display: none; } }
      `}</style>
    </div>
  );
}
