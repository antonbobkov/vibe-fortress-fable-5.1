/** Trace only (branch t-dead-measure-sweeps-tr, not for master): a sweep seed to TRACE_END, its siege and its mourners. */
import { it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import { runThreeYearsSeed } from './three_years_seeds.test';
const END = Number(process.env['TRACE_END'] ?? 200) * TICKS_PER_DAY;
const FROM = Number(process.env['TRACE_FROM'] ?? 182) * TICKS_PER_DAY;
it('trace siege', () => {
  const seed = process.env['TRACE_SEED'] ?? 'three-years-p4-4';
  const peril = Number(/-p(\d)-/.exec(seed)?.[1] ?? 4);
  let deaths = 0; const byDay: Record<number, number> = {};
  let last = ''; let pop = 0;
  try {
    runThreeYearsSeed(seed, peril, Number(process.env['TRACE_SHIFT'] ?? 150), (w) => {
      const ents = w.game.world.entities;
      const st = (i: number): string => i < 0 ? '-1' : `${w.map.xOf(i)},${w.map.yOf(i)},${w.map.zOf(i)}`;
      const dwarves = () => ents.with(C.Labors).filter((id) => ents.get(id, C.Creature)?.faction === 'fortress');
      const dwarfSpecies = w.game.registry.table('creatures').index('dwarf');
      w.game.world.onEvents((events) => {
        const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
        for (const e of events) {
          if (e.type === 'CreatureDied' && e['species'] === dwarfSpecies && e['faction'] === 'fortress') { deaths += 1; byDay[day] = (byDay[day] ?? 0) + 1; }
          if (/^(AlertChanged|DoorBroken|LockPicked|RaidArrived|RaidEnded|AmbushSprung|FortressShutOut|WakeHeld|SatWithTheDead|Buried|RemainsBuried|NamesRead|ImmigrantsArrived|Lingered|LaidToRest|BogBodySurfaced|Mist|RestlessRose|MereQuiet|Raised|RisenFell)/.test(e.type) ||
            (w.tick >= FROM && (e.type === 'BuildingStateChanged' && /locked|open|destroyed|broken/.test(String(e['state'])) || e.type === 'BuildingDestroyed')) ||
            (e.type === 'CreatureDied' && (e['species'] === dwarfSpecies || w.tick >= FROM))) console.log(`[ev] t${w.tick} d${day} ${typeof e['tile'] === 'number' ? st(e['tile'] as number) : ''} ${JSON.stringify(e).slice(0, 210)}`);
        }
        const alert = w.game.world.fortress.alert;
        if (w.tick % 600 === 0) {
          let h = 17; let n = 0;
          for (const id of ents.with(C.Creature)) { const p = ents.get(id, C.Position); if (p !== undefined) { n += 1; h = (Math.imul(h, 31) + id * 7 + p.x + 64 * p.y + 4096 * p.z) | 0; } }
          console.log(`[dig] t${w.tick} ${n} ${(h >>> 0).toString(16)}`);
          pop = dwarves().length;
        }
        if (w.tick % 20 === 0) {
          const m = dwarves().filter((id) => { const a = ents.get(id, C.Brain)?.activity; return a === 'wake' || a === 'grave'; });
          const s = `${alert} ${m.map((id) => { const p = ents.get(id, C.Position); return `${ents.get(id, C.Brain)?.activity}@${p?.x},${p?.y},${p?.z}`; }).join(' ')}`;
          if (alert !== 'calm' && m.length > 0 && s !== last) console.log(`[mourn] t${w.tick} ${s}`);
          last = s;
        }
        if (w.tick >= FROM && alert === 'hearth' && w.tick % 40 === 0) {
          const at = ents.with(C.Creature).map((id) => { const c = ents.get(id, C.Creature); const p = ents.get(id, C.Position); const b = ents.get(id, C.Brain); return p === undefined || c === undefined ? '' : c.species === dwarfSpecies ? `D${p.x},${p.y},${p.z}:${b?.behavior ?? ''}/${b?.activity ?? ''}` : ents.get(id, C.Hostile) !== undefined ? `H${p.x},${p.y},${p.z}` : ''; }).filter((x) => x !== '');
          console.log(`[at] t${w.tick} ${at.join(' ')}`);
        }
        if (w.tick >= END) throw new Error('trace end');
      });
    });
  } catch (e) { if (!String(e).includes('trace end')) throw e; }
  console.log(`[end] ${JSON.stringify({ seed, shift: process.env['TRACE_SHIFT'], pop, deaths, byDay })}`);
}, 3_600_000);
