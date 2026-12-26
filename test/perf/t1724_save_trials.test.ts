/**
 * T-1724: what the send screen's trials say of a save: each squad against each place the hall knows, by storm and by stealth, with
 * and without a miner and a medic. A measurement, not a gate: it runs only with `T1724_SAVE` (a file), writes one JSON row a cell to
 * `T1724_OUT` (default `.vite/t1724.jsonl`) and prints who is in the squads. `T1724_N` trials a cell (24); `RAID_PERILS` as in `ground-perils.ts`.
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadGame } from '@app/game-save';
import { Pocket } from '@app/pocket';
import { SortieTrials, turnBackAt } from '@app/sortie-record';
import { C } from '@core/components';
import { trialEnd } from '@core/reckoning';
import type { EntityId } from '@core/types';
import { goodWorth, type SortieOrder, type SortiesReader, type SortieWay } from '@systems/sorties';
import type { CombatReader } from '@systems/combat/reader';
import { registry } from '../unit/ui/ui-fixture';
import { tunePerils } from './ground-perils';

const SAVE = process.env['T1724_SAVE'] ?? '';
const OUT = process.env['T1724_OUT'] ?? '.vite/t1724.jsonl';
const N = Number(process.env['T1724_N'] ?? 24);

describe.runIf(SAVE !== '')('T-1724 the trials of a save', () => {
  it('measures', async () => {
    tunePerils();
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    const { game } = await loadGame(new Uint8Array(readFileSync(SAVE)), { registry, now: () => 0 });
    const reader = game.world.readers.of<SortiesReader>('27');
    const { entities } = game.world;
    const names = registry.table<{ id: string }>('skills');
    const choices = reader.choices();
    const squads = game.world.readers.of<CombatReader>('16').squads();
    for (const s of choices.squads) {
      const who = s.goes.map((id: EntityId) => {
        const level = entities.get(id, C.Skills)?.level ?? [];
        const of = (skill: string): number => level[names.index(skill)] ?? 0;
        const arms = Math.max(...['axe', 'sword', 'hammer', 'mace', 'spear', 'crossbow', 'bow'].map(of));
        const kit = entities.get(id, C.Equipment);
        const thing = (item: EntityId): string => { const it = entities.get(item, C.Item); return it === undefined ? '-' : `${registry.table('materials').idOf(it.material)} ${registry.table('items').idOf(it.type)} q${it.quality}`; };
        return `arms ${arms} shield ${of('shield')} dodge ${of('dodge')} armour ${of('armor_use')} agi ${entities.get(id, C.Attributes)?.agi} tou ${entities.get(id, C.Attributes)?.tou}: ${thing(kit?.weapon ?? 0)}, ${thing(kit?.armor.body ?? 0)}`;
      });
      console.log(`${squads.find((q) => q.id === s.id)?.name ?? s.id}: goes ${s.goes.length}, stays ${s.stays.map((x) => x.why).join(' ')}\n  ${who.join('\n  ')}`);
    }
    const medic = choices.hands.find((h) => h.as.includes('medic'))?.id;
    const miner = choices.hands.find((h) => h.as.includes('miner') && h.id !== medic)?.id;
    const trials = new SortieTrials(game);
    for (const s of choices.squads) for (const p of reader.seen()) for (const way of ['storm', 'sneak'] as SortieWay[]) for (const hands of [[], [miner, medic].filter((h) => h !== undefined)]) {
      if (p.known === 'rumoured' || p.empty !== undefined || s.goes.length < 4) continue;
      const bare: SortieOrder = { place: p.key, way, squads: [s.id], members: [], hands, beasts: [], first: [], turnBack: 'third', confirmed: [] };
      const order = { ...bare, confirmed: reader.check(bare).confirmations.map((c) => c.id) };
      const record = trials.record(order);
      if (record === null) continue;
      const ends = Array.from({ length: N }, (_, n) => trialEnd(new Pocket({ ...record, ...trials.patch(order, n + 1), turnBack: turnBackAt(order.turnBack, s.goes.length + hands.length) }).seal()));
      appendFileSync(OUT, `${JSON.stringify({
        squad: squads.find((q) => q.id === s.id)?.name, place: p.name, kind: p.kind, holder: p.holder, days: p.days, way, hands: hands.length, n: N,
        won: ends.filter((e) => e.outcome !== 'turned_back' && e.outcome !== 'lost').length, back: ends.filter((e) => e.outcome === 'turned_back').length,
        down: ends.filter((e) => e.down > 0).length, gone: ends.filter((e) => e.gone + e.taken > 0).length, lost: ends.reduce((sum, e) => sum + e.gone + e.taken, 0) / N,
        worth: Math.round(ends.reduce((sum, e) => sum + e.takings.reduce((w, t) => w + goodWorth(t, registry) * t.count, 0), 0) / N),
      })}\n`);
    }
  }, 3 * 3600 * 1000);
});
