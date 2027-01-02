/**
 * A loaded save leaves nothing of the world played before (`reports/audits/2027-01-02-long-session.md`): three holders, each of
 * 25 to 46 MB in a great hall, were the glyph map's last frame in graphics mode and two memos that kept the world they were made in.
 */
import { readFileSync } from 'node:fs';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import '@app/graphics-kit';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { noGrassText } from '@ui/pasture';
import { shelterArea } from '@systems/dwarves/shelter';
import { graphicsGame } from '../golden/iso/gui-pictures';
import { strings } from './ui/ui-fixture';

setFlagsFromString('--expose_gc');
const collect = runInNewContext('gc') as () => void;

const HOLDERS = ['the picture of a save', 'the shelters', 'the grass of the land'] as const;

it.each(HOLDERS)('the world before a load is let go by %s', async (holder) => {
  const { game } = graphicsGame('old-world-let-go');
  const blob = new Uint8Array(readFileSync('test/fixtures/played-fortress.deepholm'));
  game.enterLoaded(await game.host.load(blob));
  const before = ((): WeakRef<object> => {
    const { readers, world } = game.host;
    if (holder === 'the picture of a save') game.thumbnail();
    else if (holder === 'the shelters') shelterArea(world.map, readers, world.map.index(1, 1, Z));
    else expect(noGrassText(readers, strings, 'mule')).toBeNull();
    return new WeakRef(world);
  })();
  game.render();
  game.enterLoaded(await game.host.load(blob));
  game.render();
  // What a WeakRef gave is held until the job ends.
  for (let k = 0; k < 20 && before.deref() !== undefined; k += 1) { await new Promise((done) => { setTimeout(done, 20); }); collect(); }
  expect(before.deref() === undefined).toBe(true);
});
