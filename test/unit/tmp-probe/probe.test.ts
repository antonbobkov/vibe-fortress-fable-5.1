import { it } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { isoRegistry } from '../../golden/iso/iso-harness';

it('probe', async () => {
  const { game } = await loadGame(new Uint8Array(readFileSync('E:/code/vibe-games/vibe-fortress-fable-5.1/out/t-playtest-10-shots/pt10a-d13.deepholm')), { registry: isoRegistry(), now: () => 0 });
  const c = game.world.calendar;
  console.log('hour', c.hour, 'tick', c.tick, 'daylight', c.isDaylight, 'wagon', JSON.stringify(game.arrival?.wagon));
}, 120000);
