/**
 * 10 § The midwinter feast, the first winter: how many first-year halls can keep one, how good it is, and what getting ready
 * costs them. Observation only; not part of `npm test`. `FIRST_MIDWINTER_CASES` names the halls, comma-separated
 * `seed:peril:shift:arm`. Each is the scripted hall, whose player has not heard of fine cooking before the feast's page names
 * it, played through its first year and half of its second. `arm` is what the player does about the feast:
 *
 *  - `none`: lets it go;
 *  - `late`: hears of it in winter only, as before the first year's early offer, calls it and gets ready from that day;
 *  - `early`: calls it on the day of autumn it is offered, and gets ready from that day.
 *
 * Getting ready is what the page says: seats beside tables in the halls it has, fine cooking researched and good meals cooked,
 * and as much more drink brewed as the feast takes. Each hall writes a line to `out/first-midwinter.jsonl`.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=cases -f file=test/perf/first_midwinter.test.ts -f max_parallel=8 -f cases='["FIRST_MIDWINTER_CASES=three-years-p0-1:0:0:none,three-years-p0-1:0:0:late,three-years-p0-1:0:0:early"]'
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync } from 'node:fs';
import type { Command, CommandResult } from '@core/commands';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader, MidwinterView } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { MoraleReader } from '@systems/morale/reader';
import { command } from '../scenarios/script-commands';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld, type FortressState } from '../scenarios/three_years_fortress';
import type { TestWorld } from '../scenarios/test-world';
import { MonsterWatch } from './monster_watch';

const CASES = (process.env['FIRST_MIDWINTER_CASES'] ?? '').split(',').filter((c) => c !== '');
const GOOD_COOKING = new Set(['kit_fine', 'kit_feast']);
const WINTER_DAY = 84;
const DAYS = DAYS_PER_YEAR * 1.5;

/** Tables and chairs on the halls' free floor until everybody has a seat; the shops are asked for what the stores lack. */
function setSeats(w: TestWorld, state: FortressState, guests: number): number {
  const buildings = w.readers.of<BuildingsReader>('14');
  const free = new Set([...state.diningHallTiles, ...state.hearthHallTiles].filter((t) => w.readers.pathing.passable(t, 'walker') && buildings.at(t) === 0));
  const beside = (t: number): number[] => [1, -1, w.map.w, -w.map.w].map((d) => t + d).filter((n) => free.has(n));
  const tables = new Set(buildings.byType('table').map((id) => buildings.get(id)?.origin ?? -1));
  const planned = buildings.byType('chair').filter((id) => [1, -1, w.map.w, -w.map.w].some((d) => tables.has((buildings.get(id)?.origin ?? -1) + d))).length;
  let short = guests - planned;
  let asked = 0;
  const place = (buildingType: string, origin: number): void => {
    if (!command(w, { type: 'PlaceBuilding', buildingType, origin, orientation: 0, materialChoice: 0, priority: 3 }).ok) return;
    asked += 1;
    free.delete(origin);
  };
  for (const table of tables) {
    for (const seat of beside(table)) if (short > 0) { place('chair', seat); short -= 1; }
  }
  while (short > 0) {
    const table = Array.from(free).sort((a, b) => beside(b).length - beside(a).length || a - b)[0];
    if (table === undefined || beside(table).length === 0) break;
    const seats = beside(table);
    place('table', table);
    for (const seat of seats) if (short > 0) { place('chair', seat); short -= 1; }
  }
  return asked;
}

function getReady(w: TestWorld, state: FortressState, feast: MidwinterView): number {
  const need = (part: string): number => feast.parts.find((p) => p.part === part)?.need ?? 0;
  const order = (shop: string, recipeId: string, threshold: number): void => {
    command(w, { type: 'AddWorkOrder', workshopId: state.placedIds[shop] ?? 0, order: { recipeId, mode: 'maintain', threshold, priority: 4 } });
  };
  order('kitchen', 'cook_fine_meal', need('meals'));
  order('still', 'brew', need('ale') + 80);
  return setSeats(w, state, need('seats'));
}

function hall(seed: string, peril: number, shift: number, arm: string): void {
  const w = threeYearsWorld(seed, peril);
  const watch = new MonsterWatch(w.game);
  const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
  const items = w.readers.of<ItemsReader>('13');
  const dwarves = w.readers.of<DwarvesReader>('10');
  const rows: Record<string, number>[] = [];
  const told: Record<string, unknown>[] = [];
  const waves: Record<string, unknown>[] = [];
  let studied = 0;
  w.game.world.onEvents((batch) => {
    for (const e of batch as readonly GameEvent[]) {
      if (['MidwinterOffered', 'MidwinterFeast', 'MidwinterPutOff'].includes(e.type)) told.push({ day: day(), type: e.type, grade: e['grade'], came: e['came'], hall: e['hall'], ale: e['ale'], meals: e['meals'], short: e['short'], over: e['over'] });
      if (e.type === 'StudyCompleted' && e['studyId'] === 'kit_fine') studied = day();
      if (e.type === 'ImmigrantsArrived') waves.push({ day: day(), count: e['count'] });
    }
  });
  let called = 0;
  // The script's player orders good meals with its first kitchen: this one does not know the study before the feast's page names it.
  const world = w.game.world as { applyCommand(cmd: Command): CommandResult };
  const apply = world.applyCommand.bind(w.game.world);
  world.applyCommand = (cmd) => (called === 0 && GOOD_COOKING.has(String((cmd['order'] as { studyId?: string } | undefined)?.studyId)) ? { ok: false, reason: 'precondition_failed' } : apply(cmd));
  if (shift > 0) w.step(shift);
  const state = setupThreeYearsFortress(w);
  const t0 = Date.now();
  let pieces = 0;
  let onDay: unknown;
  let failed: string | undefined;
  let seen = 0;
  try {
    while (w.tick < DAYS * TICKS_PER_DAY) {
      playThreeYears(w, state, w.tick < 20 * TICKS_PER_DAY ? 100 : 300);
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
      const feast = dwarves.midwinter();
      if (feast?.state === 'offered' && arm !== 'none' && day() < DAYS_PER_YEAR && (arm === 'early' || day() >= WINTER_DAY + 4)) {
        w.game.world.applyCommand({ type: 'AnswerMidwinter', answer: 'yes' } as never);
        called = day();
        pieces = getReady(w, state, feast);
      }
      if (feast !== null && feast.days === 0) onDay = feast.parts;
      if (feast?.state === 'called' && day() !== seen) pieces += setSeats(w, state, feast.parts.find((p) => p.part === 'seats')?.need ?? 0);
      if (day() === seen || day() < 70) continue;
      seen = day();
      rows.push({ day: seen, hall: dwarves.list().length, food: items.countMatching({ edible: true }), drink: items.count('drink'), good: items.count('fine_meal') + items.count('lavish_meal'), spirit: Math.round(w.readers.of<MoraleReader>('15').hallSpirit()) });
    }
  } catch (error) { failed = String((error as Error).message).slice(0, 300); }
  mkdirSync('out', { recursive: true });
  const row = { seed, peril, shift, arm, called, pieces, studied, onDay, told, waves, dead: watch.figures.dwarves, rows, played: day(), ...(failed === undefined ? {} : { failed }), ms: Date.now() - t0 };
  appendFileSync('out/first-midwinter.jsonl', `${JSON.stringify(row)}\n`);
  console.log(`FIRST MIDWINTER ${seed}:${peril}:${shift}:${arm} ${JSON.stringify(told)} dead ${watch.figures.dwarves.length} (${Math.round((Date.now() - t0) / 1000)} s)`);
}

describe('the first midwinter in halls played by script', () => {
  for (const one of CASES) it(one, () => { const [seed, peril, shift, arm] = one.split(':'); hall(seed!, Number(peril), Number(shift), arm!); }, 18_000_000);
  it.skipIf(CASES.length > 0)('has halls to play', () => { /* FIRST_MIDWINTER_CASES names them. */ });
});
