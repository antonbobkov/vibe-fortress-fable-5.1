/**
 * T-1678: the rules of the front of a tile (16 § Attack cooldown) switched off for a comparison, by `FRONT_RULE`: `cap0` any number
 * strike from one tile, as before T-1630; `round0` four do and nobody goes round; unset, the game. For a file's `vi.mock` factories.
 */
type Front = typeof import('@systems/combat/front');
type Round = typeof import('@systems/combat/go-round');

const RULE = process.env['FRONT_RULE'] ?? '';
if (!['', 'cap0', 'round0'].includes(RULE)) throw new Error(`FRONT_RULE: ${RULE}?`);

export async function front(original: () => Promise<Front>): Promise<Front> {
  const real = await original();
  return { ...real, inFront: (...args) => RULE === 'cap0' || real.inFront(...args) };
}

export async function goRound(original: () => Promise<Round>): Promise<Round> {
  const real = await original();
  class GoRound extends real.GoRound {
    override step(...args: Parameters<InstanceType<Round['GoRound']>['step']>): number {
      return RULE === '' ? super.step(...args) : -1;
    }
  }
  return { ...real, GoRound };
}
