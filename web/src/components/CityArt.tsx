import { layoutCity, LOT, SPRITE } from '../utils/mapLayout';
import cheer from '../assets/city/guide-cheer.svg';
import polls from '../assets/city/polls.svg';

/** The voter's city: one building per stop, pale until visited, with the polls in front. */
export default function CityArt({ stops, lit }: { stops: { id: string; art: string }[]; lit: (id: string) => boolean }) {
  const { lots, guide, width, height } = layoutCity(stops.map((s) => s.id));
  return (
    <svg className="city" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {lots.map((l) => (
        <path key={l.id} className="city__lot" d={`M${l.x} ${l.y - LOT.d / 2 + 3}l${LOT.w / 2 - 5} ${LOT.d / 2 - 3}-${LOT.w / 2 - 5} ${LOT.d / 2 - 3}-${LOT.w / 2 - 5}-${LOT.d / 2 - 3}z`} />
      ))}
      {lots.map((l) => (
        <image
          key={l.id}
          className={l.id === 'polls' || lit(l.id) ? undefined : 'city__pale'}
          href={stops.find((s) => s.id === l.id)?.art ?? polls}
          x={l.x - SPRITE.x}
          y={l.y - SPRITE.y}
          width={SPRITE.w}
          height={SPRITE.h}
        />
      ))}
      <image href={cheer} {...guide} />
    </svg>
  );
}
