/** Play-test 67: what a player of the grown hall was told twice, or not told at all. */
import { describe, expect, it } from 'vitest';
import { AnnouncementLog } from '@ui/announcements';
import { inputStep } from '@ui/input-step';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

describe('play-test 67', () => {
  it('an order that waits for a raw good says where it comes from: nitre, brightleaf, reed, a load of soil', () => {
    const w = new TestWorld({ seed: 'p67-source', world: 'flat-test', embark: 'none' });
    const step = (item: string) => inputStep({ readers: w.readers, registry: w.game.registry, strings }, { parts: [item] })?.text;
    expect(step('nitre')).toBe('from dung and potash in a nitre bed: [b] Special');
    expect(step('brightleaf')).toBe('from gathering outdoors');
    expect(step('reed')).toBe('from gathering at the water');
    expect(step('soil_load')).toBe('from digging clay, sand or peat');
  });

  it('the first deepsilver is told once in a hall, and not again after a load', () => {
    const w = new TestWorld({ seed: 'p67-once', world: 'flat-test', embark: 'none' });
    const cut = { type: 'DeepsilverMined', tile: w.index(5, 5, 20) } as const;
    const open = () => { const log = new AnnouncementLog(strings, w.game.registry); log.register(w.game.world.registrations.announcements); return log; };
    const ui = defaultUiState(20);
    const first = open();
    expect(first.announce(cut, w.readers, 1, ui.onceTold)?.severity).toBe('alert');
    expect(first.announce(cut, w.readers, 2, ui.onceTold)).toBeNull();
    const loaded = defaultUiState(20);
    fromSaved(loaded, toSaved(ui, first.lines));
    expect(open().announce(cut, w.readers, 3, loaded.onceTold)).toBeNull();
  });
});
