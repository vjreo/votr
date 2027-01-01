import { useId } from 'react';

/** A round patch: two curved lines around a detail of the stop's own poster. */
export default function Badge({ top, bottom, art }: { top: string; bottom: string; art: string }) {
  const id = useId();
  // Long words get a smaller size so the two lines never meet.
  const size = (s: string, room: number) => Math.min(22, Math.round((room / Math.max(s.length, 1)) * 1.45));
  return (
    <svg className="badge" viewBox="0 0 200 200" role="img" aria-label={`${top}. ${bottom}`}>
      <defs>
        <path id={`${id}a`} d="M26 100A74 74 0 0 1 174 100" />
        <path id={`${id}b`} d="M11 100A89 89 0 0 0 189 100" />
        <clipPath id={`${id}c`}><circle cx="100" cy="100" r="60" /></clipPath>
      </defs>
      <circle cx="100" cy="100" r="98" fill="#f7ebcb" />
      <circle cx="100" cy="100" r="95" fill="#b3431c" />
      <circle cx="100" cy="100" r="64" fill="#f7ebcb" />
      <image href={art} x="34" y="14" width="132" height="165" preserveAspectRatio="xMidYMax slice" clipPath={`url(#${id}c)`} />
      <text textAnchor="middle" style={{ fontSize: size(top, 232) }}><textPath href={`#${id}a`} startOffset="50%">{top}</textPath></text>
      <text textAnchor="middle" style={{ fontSize: size(bottom, 250) }}><textPath href={`#${id}b`} startOffset="50%">{bottom}</textPath></text>
    </svg>
  );
}
