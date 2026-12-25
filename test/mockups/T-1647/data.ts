/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** T-1647, mock-up code, NOT FOR MASTER: one real world, a hall on it, and the places it has heard of. */
import { generate } from '@systems/worldgen';
import { landDistances } from '@systems/worldgen/stages/civilizations';
import { registry } from './mock';
import type { Kind } from './marks';

export const SIZE = 64;
export const world: any = generate('hall-29', SIZE, registry);
export const HALL = { x: 42, y: 32 };
const id = (x: number, y: number): number => y * SIZE + x;
const regions = world.regions.map((r: any) => ({ ...r, x: r.id % SIZE, y: Math.floor(r.id / SIZE) }));
export const cost: number[] = landDistances({ ...world, regions } as never, regions[id(HALL.x, HALL.y)]);
export const REACH = 12;
export const isSea = (x: number, y: number): boolean => x < 0 || y < 0 || x >= SIZE || y >= SIZE || world.regions[id(x, y)].biome === 'ocean';
export const inReach = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < SIZE && y < SIZE && (cost[id(x, y)] as number) <= REACH;
export const biomeAt = (x: number, y: number): string => (isSea(x, y) ? 'ocean' : world.regions[id(x, y)].biome);

export interface Place { kind: Kind; name: string; what: string; x: number; y: number; days: number; way: string; state: 'only heard of' | 'known' | 'scouted'; who: string; holds: string; ours?: string; note?: string; want?: string; side: 'l' | 'r' | 'b' | 't' }
const place = (p: Omit<Place, 'days'>): Place => ({ ...p, days: cost[id(p.x, p.y)] as number });
export const PLACES: Place[] = [
  place({ kind: 'barrow', name: 'The Long Sleepers', what: 'barrow field', x: 39, y: 31, way: 'W', state: 'known', who: 'five mounds, a wight in each', holds: 'a bronze weapon and a gold ring in each', side: 'l' }),
  place({ kind: 'bandits', name: 'Reedmoor', what: 'bandit camp', x: 44, y: 29, way: 'NE', state: 'known', who: 'a band of bandits', holds: 'cloth, cheese, salt', ours: 'a caged Hillfolk merchant', side: 't' }),
  place({ kind: 'unknown', name: 'a cave', what: 'a cave, a week north', x: 41, y: 26, way: 'N', state: 'only heard of', who: 'not known', holds: 'not known', side: 'r' }),
  place({ kind: 'lair', name: "The dawn troll's lair", what: 'lair', x: 45, y: 36, way: 'SE', state: 'known', who: 'the dawn troll', holds: 'its heart is worth having', side: 'r' }),
  place({ kind: 'cave', name: 'Cinder Hole', what: 'beast cave', x: 40, y: 36, way: 'SW', state: 'scouted', who: '5 cave crawlers', holds: 'brimstone 14, ember newts 3, obsidian 6', want: 'brimstone', side: 'l' }),
  place({ kind: 'camp', name: "Crow's Knuckle", what: 'goblin camp', x: 48, y: 29, way: 'E', state: 'known', who: 'a band of goblins', holds: 'iron arms, a powder keg', ours: 'a pewter mug: ours', side: 'r' }),
  place({ kind: 'unknown', name: 'a camp', what: 'a camp, nine days south', x: 44, y: 39, way: 'S', state: 'only heard of', who: 'not known', holds: 'not known', side: 'r' }),
  place({ kind: 'old_hall', name: 'Emberhall', what: 'old hall', x: 35, y: 33, way: 'W', state: 'known', who: 'its own dead, by night', holds: 'iron bars, an anvil, old arms', note: 'Ours once. It fell in its sixth year.', side: 'l' }),
  place({ kind: 'hold', name: "Ash's Spite", what: 'goblin hold', x: 55, y: 34, way: 'E', state: 'known', who: 'a horde of goblins', holds: 'steel, ironwood', note: 'Too far to walk.', side: 'l' }),
];
export const at = (name: string): Place => PLACES.find((p) => p.name === name) as Place;
/** The road from the hall to a place, region by region. */
export function road(p: Place): [number, number][] {
  let x = p.x, y = p.y; const out: [number, number][] = [[x, y]];
  while (cost[id(x, y)] !== 0 && out.length < 60) {
    const step = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).filter(([a, b]) => !isSea(x + a, y + b)).sort((a, b) => (cost[id(x + a[0], y + a[1])] as number) - (cost[id(x + b[0], y + b[1])] as number) || Math.abs(x + a[0] - HALL.x) + Math.abs(y + a[1] - HALL.y) - Math.abs(x + b[0] - HALL.x) - Math.abs(y + b[1] - HALL.y))[0] as readonly [number, number];
    x += step[0]; y += step[1]; out.push([x, y]);
  }
  return out.reverse();
}
export { id as regionId };
