import { useId } from 'react';

/** A round patch: two curved lines around the stop's own building. */
export default function Badge({ top, bottom, art }: { top: string; bottom: string; art: string }) {
  const id = useId();
  // Long words get a smaller size so the two lines never meet.
  const size = (s: string, room: number) => Math.min(17, Math.round((room / Math.max(s.length, 1)) * 1.3));
  return (
    <svg className="badge" viewBox="0 0 200 200" role="img" aria-label={`${top}. ${bottom}`}>
      <defs>
        <path id={`${id}a`} d="M25 100A75 75 0 0 1 175 100" />
        <path id={`${id}b`} d="M13 100A87 87 0 0 0 187 100" />
      </defs>
      <circle cx="100" cy="100" r="99" fill="#fff" />
      <circle cx="100" cy="100" r="94" fill="#0f766e" />
      <circle cx="100" cy="100" r="64" fill="#e8f3f1" />
      <image href={art} x="56" y="26" width="88" height="120" />
      <text textAnchor="middle" style={{ fontSize: size(top, 232) }}><textPath href={`#${id}a`} startOffset="50%">{top}</textPath></text>
      <text textAnchor="middle" style={{ fontSize: size(bottom, 250) }}><textPath href={`#${id}b`} startOffset="50%">{bottom}</textPath></text>
    </svg>
  );
}
