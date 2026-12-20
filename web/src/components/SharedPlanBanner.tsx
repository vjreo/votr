import { t } from '../i18n';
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
    <div className="shared-plan" role="region" aria-label={t('sharedPlanLabel')}>
      <p className="shared-plan__title">{t('sharedPlanTitle')}</p>
      <p className="shared-plan__text">
        {t('sharedPlanText', {
          count: count === 1 ? t('sharedPlanPickOne') : t('sharedPlanPicks', { count }),
          place: plan.location.place ?? 'Mecklenburg',
        })}
        {hasOwnPicks ? t('sharedPlanReplaces') : ''}
        {t('sharedPlanStays')}
      </p>
      <div className="shared-plan__actions">
        <button type="button" className="btn btn--primary" onClick={onLoad}>
          {t('sharedPlanLoad')}
        </button>
        <button type="button" className="btn btn--secondary" onClick={onDismiss}>
          {t('sharedPlanDismiss')}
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
