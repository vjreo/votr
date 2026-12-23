import { useState } from 'react';
import type { UserLocation } from '../utils/storage';
import { OFFICES } from '../data/offices';
import Explainer from './Explainer';
import { placeName } from '../utils/place';
import { t } from '../i18n';

export interface Row {
  key: string;
  label: string;
  value: string;
  officeId?: string;
  district?: string | null;
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      className={`drows__chevron${open ? ' drows__chevron--open' : ''}`}
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

/** The voter's districts, one row each. Shared by the list and the chips. */
export function districtRowsFor(location: UserLocation): Row[] {
  const place = location.place || placeName(location);
  return [
    {
      key: 'house',
      label: 'U.S. House',
      value: location.district ?? t('notMatched'),
      officeId: 'us-house',
      district: location.district,
    },
    {
      key: 'senate',
      label: 'NC Senate',
      value: location.ncSenate ? t('districtN', { n: location.ncSenate }) : t('notMatched'),
      officeId: 'nc-senate',
    },
    {
      key: 'ncHouse',
      label: 'NC House',
      value: location.ncHouse ? t('districtN', { n: location.ncHouse }) : t('notMatched'),
      officeId: 'nc-house',
    },
    { key: 'county', label: 'County', value: 'Mecklenburg', officeId: 'meck-county' },
    {
      key: 'commission',
      label: 'County Commission',
      value: location.commission ? t('districtN', { n: location.commission }) : t('notMatched'),
      officeId: 'meck-commission-district',
      district: location.commission,
    },
    { key: 'place', label: 'City/Town', value: place },
  ];
}

export default function DistrictRows({ location }: { location: UserLocation }) {
  const [open, setOpen] = useState<string | null>(null);
  const rows = districtRowsFor(location);

  return (
    <div className="drows">
      {rows.map((row) => {
        const explainer = row.officeId ? OFFICES[row.officeId] : undefined;
        const isOpen = open === row.key;
        return (
          <div key={row.key} className="drows__item">
            {explainer ? (
              <button
                type="button"
                className="drows__row"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : row.key)}
              >
                <span className="drows__label">{row.label}</span>
                <span className="drows__end">
                  <span className="drows__value">{row.value}</span>
                  <Chevron open={isOpen} />
                </span>
              </button>
            ) : (
              <div className="drows__row drows__row--static">
                <span className="drows__label">{row.label}</span>
                <span className="drows__value">{row.value}</span>
              </div>
            )}
            {isOpen && explainer && (
              <div className="drows__panel">
                <Explainer explainer={explainer} district={row.district} />
              </div>
            )}
          </div>
        );
      })}
      <style>{`
        .drows {
          background: var(--color-surface);
          border: 1px solid var(--color-border-light);
          border-radius: var(--radius-lg);
          overflow: hidden;
        }
        .drows__item + .drows__item {
          border-top: 1px solid var(--color-border-light);
        }
        .drows__row {
          display: flex;
          justify-content: space-between;
          gap: var(--space-4);
          padding: var(--space-3) var(--space-5);
          min-height: var(--tap-target-min);
          align-items: center;
          width: 100%;
          text-align: left;
          background: transparent;
        }
        .drows__row:not(.drows__row--static):hover {
          background: var(--color-surface-subtle);
        }
        .drows__label {
          font-size: var(--text-sm);
          color: var(--color-text-secondary);
        }
        .drows__end {
          display: flex;
          align-items: center;
          gap: var(--space-2);
        }
        .drows__value {
          font-size: var(--text-sm);
          font-weight: 600;
          color: var(--color-text-primary);
          text-align: right;
        }
        .drows__chevron {
          color: var(--color-text-tertiary);
          flex-shrink: 0;
          transition: transform var(--transition-fast);
        }
        .drows__chevron--open {
          transform: rotate(90deg);
        }
        .drows__panel {
          padding: 0 var(--space-5) var(--space-3);
        }
      `}</style>
    </div>
  );
}

/** Short chip text for a district row, e.g. "House NC-12" or "Charlotte". */
function chipText(row: Row): string {
  if (row.key === 'place' || row.key === 'county') return row.value;
  const short: Record<string, string> = {
    house: 'House',
    senate: 'NC Senate',
    ncHouse: 'NC House',
    commission: 'Commission',
  };
  const value = row.value.replace(/^(District|Distrito) /, '');
  return `${short[row.key] ?? row.label} ${value}`;
}

/**
 * The voter's districts as a row of chips. A chip with an office explainer
 * opens it below the row; tapping it again closes it.
 */
export function DistrictChips({ location }: { location: UserLocation }) {
  const [open, setOpen] = useState<string | null>(null);
  const rows = districtRowsFor(location).filter((r) => r.key !== 'county');
  const openRow = rows.find((r) => r.key === open);
  const explainer = openRow?.officeId ? OFFICES[openRow.officeId] : undefined;
  return (
    <div className="dchips">
      <ul className="dchips__list" aria-label={t('yourDistricts')}>
        {rows.map((row) => {
          const unmatched = row.value === t('notMatched');
          const text = unmatched ? t('notMatchedLower', { label: row.label }) : chipText(row);
          const hasExplainer = Boolean(row.officeId && OFFICES[row.officeId]);
          return (
            <li key={row.key}>
              {hasExplainer ? (
                <button
                  type="button"
                  lang={unmatched ? undefined : 'en'}
                  className={`dchips__chip${unmatched ? ' dchips__chip--unmatched' : ''}`}
                  aria-expanded={open === row.key}
                  onClick={() => setOpen(open === row.key ? null : row.key)}
                >
                  {text}
                </button>
              ) : (
                <span className="dchips__chip dchips__chip--static">{text}</span>
              )}
            </li>
          );
        })}
      </ul>
      {openRow && explainer && (
        <div className="dchips__panel">
          <p className="dchips__panel-title">
            {openRow.label} · {openRow.value}
          </p>
          <Explainer explainer={explainer} district={openRow.district} />
        </div>
      )}
      <style>{`
        .dchips__list {
          list-style: none;
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-2);
        }
        .dchips__chip {
          display: inline-flex;
          align-items: center;
          min-height: 36px;
          padding: 0 var(--space-3);
          border-radius: var(--radius-full);
          border: 1px solid var(--color-border-light);
          background: var(--color-surface);
          font-size: var(--text-sm);
          font-weight: 600;
          color: var(--color-text-primary);
        }
        button.dchips__chip:hover {
          border-color: var(--color-accent);
        }
        .dchips__chip[aria-expanded='true'] {
          background: var(--color-text-primary);
          border-color: var(--color-text-primary);
          color: var(--color-text-inverse);
        }
        .dchips__chip--unmatched {
          border-style: dashed;
          border-color: var(--color-border);
          color: var(--color-text-secondary);
        }
        .dchips__panel {
          margin-top: var(--space-3);
          padding: var(--space-4);
          background: var(--color-surface);
          border: 1px solid var(--color-border-light);
          border-radius: var(--radius-lg);
        }
        .dchips__panel-title {
          font-weight: 700;
          margin-bottom: var(--space-2);
        }
      `}</style>
    </div>
  );
}
