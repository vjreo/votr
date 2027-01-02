import { layoutCity, LOT, SPRITE } from '../utils/mapLayout';
import cheer from '../assets/city/guide-cheer.svg';
import home from '../assets/city/front-door.svg';
import { neighbor } from '../utils/neighbors';
import polls from '../assets/city/polls.svg';

/** The voter's city: their home, then one building per stop, pale until visited. A neighbor joins the front for each visit. */
export default function CityArt({ stops, lit, visited = 0 }: { stops: { id: string; art: string }[]; lit: (id: string) => boolean; visited?: number }) {
  const { lots, guide, crowd, width, height } = layoutCity(stops.map((s) => s.id), visited);
  const own: Record<string, string> = { home, polls };
  return (
    <svg className="city" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {lots.map((l) => (
        <path key={l.id} className="city__lot" d={`M${l.x} ${l.y - LOT.d / 2 + 3}l${LOT.w / 2 - 5} ${LOT.d / 2 - 3}-${LOT.w / 2 - 5} ${LOT.d / 2 - 3}-${LOT.w / 2 - 5}-${LOT.d / 2 - 3}z`} />
      ))}
      {lots.map((l) => (
        <image
          key={l.id}
          className={l.id in own || lit(l.id) ? undefined : 'city__pale'}
          href={stops.find((s) => s.id === l.id)?.art ?? own[l.id]}
          x={l.x - SPRITE.x}
          y={l.y - SPRITE.y}
          width={SPRITE.w}
          height={SPRITE.h}
        />
      ))}
      <image href={cheer} {...guide} />
      {crowd.map(({ who, ...at }) => <image key={who} href={neighbor(who)} {...at} />)}
    </svg>
  );
}
