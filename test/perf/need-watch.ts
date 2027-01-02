/**
 * Who goes without food or drink in a played hall, and why. Observation only: `W_NEEDS=1` hangs it on the halls of `long_halls.test.ts`
 * and `t1898_feast_wave.test.ts`. Every 250 ticks it writes a line for each dwarf whose thirst or hunger is 85 or more: where they are, what they do, how much
 * ground they can walk (up to 3,000 tiles) and how much food and drink lies on it. When one dies of either, the saves of the fourteen days before are kept.
 * Lines go to `out/needs-<hall>.jsonl`, saves to `out/needs-<hall>-d<day>.deepholm`. `W_NEEDS_SAVES=<day>-<day>,<day>,...` keeps the saves of those days whatever happens, each written at once.
 */
import { appendFileSync, writeFileSync } from 'node:fs';
import { gameHeader, gameSections } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { writeSave } from '@app/save-manager';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import { compressor } from '@platform/compress';
import type { ItemsReader } from '@systems/items';

const FAR = 3000;
const KEEP = 14;
const DAYS = (process.env['W_NEEDS_SAVES'] ?? '').split(',').filter((x) => x !== '').map((x) => x.split('-').map(Number));

export function watchNeeds(game: HeadlessGame, hall: string, out = 'out'): () => Promise<void> {
  if (process.env['W_NEEDS'] !== '1') return () => Promise.resolve();
  const { world } = game;
  const ent = world.entities;
  const types = game.registry.table<{ id: string; category: string }>('items');
  const kinds = game.registry.table<{ id: string }>('creatures');
  const file = `${out}/needs-${hall}.jsonl`;
  const ring = new Map<number, { header: ReturnType<typeof gameHeader>; sections: ReturnType<typeof gameSections> }>();
  const kept: typeof ring = new Map();
  const writing: Promise<void>[] = [];
  const write = async (d: number, s: { header: ReturnType<typeof gameHeader>; sections: ReturnType<typeof gameSections> }): Promise<void> => { writeFileSync(`${out}/needs-${hall}-d${d}.deepholm`, await writeSave(s.header, s.sections, compressor)); };
  const line = (o: unknown): void => { appendFileSync(file, `${JSON.stringify(o)}\n`); };
  const day = (): number => Math.floor(game.tick / TICKS_PER_DAY) + 1;

  const ground = (from: TileIndex): Set<TileIndex> => {
    const next = world.readers.pathing.searchEdges('walker');
    const seen = new Set([from]);
    for (const t of seen) { if (seen.size >= FAR) break; next(t, (to) => { seen.add(to); }); }
    return seen;
  };
  const look = (): void => {
    let stock: { drink: TileIndex[]; food: TileIndex[] } | null = null;
    for (const id of ent.with(C.Needs, C.Position)) {
      const n = ent.get(id, C.Needs)!;
      if ((n.thirst < 85 && n.hunger < 85) || ent.get(id, C.Creature)?.faction !== 'fortress') continue;
      if (stock === null) {
        stock = { drink: [], food: [] };
        const items = world.readers.of<ItemsReader>('13');
        for (const item of ent.with(C.Item)) {
          const it = ent.get(item, C.Item)!;
          const category = types.byIndex(it.type)?.category ?? '';
          const row = category.startsWith('drink') ? stock.drink : category.startsWith('food') ? stock.food : null;
          if (row !== null && (it.flags & (ItemFlag.Forbidden | ItemFlag.Merchant)) === 0) row.push(items.tileOf(item));
        }
      }
      const p = ent.get(id, C.Position)!;
      const at = world.map.index(p.x, p.y, p.z);
      const b = ent.get(id, C.Brain);
      const walk = ground(at);
      const on = (row: TileIndex[]): number => (walk.size >= FAR ? row.filter((t) => t >= 0 && world.readers.pathing.reachable(at, t, 'walker')) : row.filter((t) => walk.has(t))).length;
      line({ day: day(), tick: game.tick, id, at: [p.x, p.y, p.z], thirst: Math.round(n.thirst), hunger: Math.round(n.hunger), rest: Math.round(n.rest), doing: `${b?.behavior}/${b?.activity}`, to: b?.targetTile,
        awake: ent.get(id, C.Body)?.conscious, walk: walk.size, drink: on(stock.drink), food: on(stock.food), allDrink: stock.drink.length, allFood: stock.food.length, alert: world.fortress.alert });
    }
  };
  const step = world.step;
  world.step = (): void => {
    step.call(world);
    if (game.tick % 250 === 0) look();
    if (game.tick % TICKS_PER_DAY !== 0) return;
    ring.set(day(), { header: gameHeader(game, 'manual'), sections: gameSections(game) });
    if (DAYS.some(([first = 0, last = first]) => day() >= first && day() <= last)) writing.push(write(day(), ring.get(day())!));
    for (const d of ring.keys()) if (d <= day() - KEEP) ring.delete(d);
  };
  world.onEvents((batch) => {
    for (const e of batch) {
      if (e.type !== 'CreatureDied' || e['faction'] !== 'fortress' || (e['cause'] !== 'thirst' && e['cause'] !== 'starvation') || kinds.byIndex(Number(e['species']))?.id !== 'dwarf') continue;
      line({ died: Number(e['id']) as EntityId, day: day(), tick: game.tick, cause: e['cause'], at: Object.values(world.map.unpack(Number(e['tile']))) });
      for (const [d, s] of ring) kept.set(d, s);
    }
  });
  return async () => {
    await Promise.all(writing);
    for (const [d, s] of kept) await write(d, s);
  };
}
