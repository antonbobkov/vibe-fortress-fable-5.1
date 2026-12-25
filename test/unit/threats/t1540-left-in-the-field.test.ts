/**
 * T-1540: a fallen captain's artifact under the Hearth alert: nobody goes out to strip the body, and the
 * line that the alert can come down, and the body's view, say so (18 § Player-facing behavior; 24 § Inspection).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { GameSystem, TickContext } from '@core/system';
import { killCreature } from '@systems/health/tick';
import { stripKey } from '@systems/items';
import type { ItemsReader } from '@systems/items/reader';
import type { JobsReader } from '@systems/jobs';
import { arriveParty } from '@systems/threats/parties';
import { AnnouncementLog } from '@ui/announcements';
import { drawItemView } from '@ui/panels/look';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings, surface } from '../ui/ui-fixture';

describe('T-1540 what a raid leaves in the field', () => {
  it('waits for the alert to be lowered, and both lines say so; then it is fetched', () => {
    const w = new TestWorld({ seed: 't1540-field', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const hall = [0, 1, 2, 3].flatMap((x) => [0, 1, 2, 3].map((y) => w.index(6 + x, 6 + y, Z)));
    w.build('hearth', w.index(7, 9, Z), 'granite');
    w.zone('hearth_hall', hall);
    w.spawnDwarf({ at: w.index(7, 7, Z), name: 'Urist Ironvein' });
    const ctx = (w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(w.game.world.scheduler.byId('18') as GameSystem);
    const art = { design: { type: 'mace', material: 'iron', traits: ['old_edge'], name: 'Mirebrow' }, quality: 2, road: 'captain' as const, fromTick: 0, from: 'a goblin captain' };
    const { partyId } = arriveParty(w.game.world, registry, w.game.world.rngFor('18'), 'raid', 'gloam', 3, 'n', w.tick, 0, 2, false, 2, [], art);
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' })).toMatchObject({ ok: true });
    const party = w.game.world.entities.get(partyId, C.Party)!;
    for (const id of party.members.slice()) killCreature(ctx, id, 'killed');
    w.step(2);
    const log = new AnnouncementLog(strings, registry);
    log.register(w.game.world.registrations.announcements);
    const said = (): string | undefined => log.announce({ type: 'RaidEnded', partyId, outcome: 'repelled' } as never, w.readers, w.tick)?.line.text;
    expect(said()).toBe('The goblin raid is gone: [m] [1] lowers the alert. Until then nobody goes out for Mirebrow.');

    const held = () => w.readers.of<ItemsReader>('13').artifacts()[0]!.held === true;
    const body = Array.from(w.game.world.entities.with(C.Corpse)).find((id) => w.readers.of<ItemsReader>('13').carriedItems(id).some((i) => w.readers.entities.get(i, C.Item)?.name === 'Mirebrow'))!;
    w.until(() => w.readers.of<JobsReader>('11').byKey(stripKey(body)) !== undefined, 400);
    w.step(400);
    expect(held()).toBe(false);
    const view = surface(38, 40);
    drawItemView(view, { col: 0, row: 0, cols: 38, rows: 40 }, w.readers, registry, strings, body, Z);
    expect(view.lines().join(' ').replace(/\s+/g, ' ')).toContain('is in shelter under the Hearth alert. It waits until the alert is lowered [m].');

    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'watchful' })).toMatchObject({ ok: true });
    expect(said()).toBe('The goblin raid is gone: [m] [1] lowers the alert.');
    w.until(held, 4_000);
    expect(held()).toBe(true);
  });
});
