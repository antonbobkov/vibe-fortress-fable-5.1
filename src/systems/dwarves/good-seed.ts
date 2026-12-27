import type { ReaderSetLike } from '@core/system';
import type { DwarvesReader } from './reader';

/** `10` § The harvest evening, The seed: whether the best of this kind (a material's id) was put by at the last one. */
export function goodSeed(readers: ReaderSetLike, kind: string): boolean {
  return readers.has('10') && readers.of<Partial<DwarvesReader>>('10').goodSeed?.(kind) === true;
}
