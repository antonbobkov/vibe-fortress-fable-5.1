/**
 * T-1252 probe (T1252_PROBE=1, not in npm test): `defence_year` to day 31, where with one seed per
 * `plant` job a dwarf died `killed` with no killer, one tick after a blow. Prints, tagged `[t1252p]`,
 * every event that names the dwarf (T1252_ID, default 16777737) and every blow with no attacker, with
 * the tick, and from T1252_FROM the dwarf's place, behaviour and job every 10 ticks.
 * Read-only: it writes no simulation state and draws no random number.
 */
import { describe, it } from 'vitest';
import { C } from '@core/components';
import type { JobsReader } from '@systems/jobs';
import { playDefenceYear } from '../scenarios/defence_year_fortress';

const ON = process.env['T1252_PROBE'] === '1';
const ID = Number(process.env['T1252_ID'] ?? 16777737);
const FROM = Number(process.env['T1252_FROM'] ?? 35800);
const TO = Number(process.env['T1252_TO'] ?? 36400);

describe.skipIf(!ON)('T-1252 death probe', () => {
  it('traces the dwarf', () => {
    const log = (s: string): void => console.log(`[t1252p] ${s}`);
    let lastLook = 0;
    playDefenceYear({
      ticks: TO,
      watchEvery: 10,
      observe: (tw) => {
        tw.game.world.onEvents((batch) => {
          for (const e of batch) {
            const text = JSON.stringify(e);
            const names = Object.values(e).some((v) => v === ID);
            const blind = e.type === 'DamageDealt' && Number(e['attackerId'] ?? 0) === 0;
            if (names || blind || (tw.tick >= FROM && /Blast|Fell|Fall|Collapse|Cave|Bridge|Tree|Chop/.test(e.type))) log(`tick ${tw.tick} ${text}`);
          }
        });
      },
      watch: (tw) => {
        if (tw.tick < FROM || tw.tick - lastLook < 10) return;
        lastLook = tw.tick;
        const ent = tw.game.world.entities;
        const pos = ent.get(ID, C.Position);
        if (pos === undefined) return;
        const jobs = tw.readers.of<JobsReader>('11');
        const job = jobs.forWorker(ID);
        const tile = tw.index(pos.x, pos.y, pos.z);
        log(`look ${tw.tick} at ${pos.x},${pos.y},${pos.z} kind ${tw.map.kindAt(tile)} below ${tw.map.kindAt(tw.map.below(tile))} behaviour ${ent.get(ID, C.Brain)?.behavior ?? '?'} job ${job === undefined ? '-' : `${jobs.typeOf(job.id)} ${job.key} ${job.state}`}`);
      },
    });
  });
});
