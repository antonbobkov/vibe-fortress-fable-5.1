/**
 * A hostile's sections in its view (18's `creature › hostile`, `ui-screens/fortress-screen.md` §
 * Inspection panel): party, role and state, each a dim label and a value, in the Threats panel's
 * words. `Party` names the party as the log does, with its members on the map and what it is doing
 * ("goblin raid, 7 of 10, attacking"); `Morale` its morale in words while it has not broken; `Role`
 * the member's part in it ("archer", "captain, leads the party"); `Leader` the member that leads it,
 * a link; `State` "hostile", then "breaking a door", "carrying loot" and "lost its nerve" while they
 * hold; `Carries` each artifact on it, a link, with every sentence of what it does. A creature the map hides (a stealthed hostile not yet spotted) is never counted, named or
 * linked: the view of one is not drawn at all (24 § Inspection).
 */

import { C, type Party } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { ThreatsReader } from '@systems/threats';
import { creatureNameOf } from '../creature-name';
import { beastMinds, carriedArtifacts, partyCountWords, partyDoingWords, partyWords } from '../raid-lines';
import type { Strings } from '../strings';
import type { Span } from './look-links';

/** The species that comes for what was taken from its grave (18). */
const GRAVE_WIGHT = 'barrow_wight';

/** One row of the hostile's sections: its label's key and its value. */
export interface HostileField {
  readonly name: HostileFieldName;
  readonly value: readonly Span[];
}

/** Every label of the sections, in their order; `ui.look.hostile.field.<name>`. */
export const HOSTILE_FIELDS = ['party', 'morale', 'role', 'leader', 'state', 'carries'] as const;
export type HostileFieldName = (typeof HOSTILE_FIELDS)[number];

interface HostileContext {
  readonly readers: ReaderSet;
  readonly registry: Registry;
  readonly strings: Strings;
  /** Whether the map draws a creature (look.ts's `creatureShown`); a link goes only to one it does. */
  readonly shown: (id: EntityId) => boolean;
}

/** A member stealth still hides: stealthed and not spotted (18 § Stealth). */
function hidden(readers: ReaderSet, id: EntityId): boolean {
  const h = readers.entities.get(id, C.Hostile);
  return h?.stealthed === true && h.spotted !== true;
}

/** The member's part in its party in words; a role with no words reads as itself. */
function roleWords(strings: Strings, role: string): string {
  const key = `ui.look.hostile.role.${role}`;
  return strings.has(key) ? strings.get(key) : role.replace(/_/g, ' ');
}

/** A creature by a name of its own, else by its species's name ("goblin captain"), a link to its view. */
function creatureSpan(ctx: HostileContext, id: EntityId): Span[] {
  return [{ text: creatureNameOf(ctx.readers, ctx.registry, id), target: { kind: 'creature', id } }];
}

/** What one that is let be does to people: nothing, or it goes for whoever comes near, or for the one dwarf it wants. */
function quietWords(ctx: HostileContext, party: Party | undefined): string {
  const { strings, readers } = ctx;
  // 18 § Party AI, Shut in.
  if (party?.shutIn?.truce !== undefined) return strings.get('ui.look.hostile.truce');
  const beast = party?.beast;
  if (beast?.marked !== undefined && readers.entities.alive(beast.marked)) return strings.get('ui.look.hostile.marked', { name: readers.entities.get(beast.marked, C.Creature)?.name ?? '' });
  return strings.get(beast !== undefined && beastMinds(ctx.registry, beast.species) ? 'ui.look.hostile.minds' : 'ui.look.hostile.quiet');
}

/**
 * The rows of a hostile's sections, in the inspector list's order; none for a creature that is not
 * hostile, or that the map hides.
 */
export function hostileFields(ctx: HostileContext, id: EntityId): HostileField[] {
  const { readers, strings } = ctx;
  const hostile = readers.entities.get(id, C.Hostile);
  if (hostile === undefined || hidden(readers, id)) return [];
  const out: HostileField[] = [];
  const row = (name: HostileFieldName, value: readonly Span[]): void => { out.push({ name, value }); };
  const text = (value: string): Span[] => [{ text: value }];
  const threats = readers.has('18') ? readers.of<ThreatsReader>('18') : null;
  const party = hostile.partyId !== 0 ? threats?.party(hostile.partyId) : undefined;
  if (party !== undefined && threats !== null) {
    // The Threats panel's words, counting only the members the map does not hide.
    const count = partyCountWords(strings, readers, party, (m) => !hidden(readers, m));
    row('party', text(party.purpose === 'beast' ? strings.get('ui.look.hostile.beast', { party: partyWords(strings, ctx.registry, party), doing: partyDoingWords(strings, readers, party, ctx.registry) })
      : strings.get('ui.look.hostile.party', { party: partyWords(strings, ctx.registry, party, readers), count, doing: partyDoingWords(strings, readers, party, ctx.registry) })));
    const morale = party.state === 'retreat' ? '' : threats.moraleWord(hostile.partyId);
    if (morale !== '') row('morale', text(morale));
  }
  // 18 § What a grave wants back: a wight that walked in is no dead of the battlefield.
  const wight = hostile.role === 'restless' && ctx.registry.table<{ id: string }>('creatures').byIndex(readers.entities.get(id, C.Creature)?.species ?? -1)?.id === GRAVE_WIGHT;
  const role = roleWords(strings, hostile.keeper !== undefined ? 'keeper' : wight ? 'wight' : hostile.role);
  const leads = party !== undefined && party.purpose !== 'beast' && party.leaderId === id;
  row('role', text(leads ? strings.get('ui.look.hostile.leads', { role }) : role));
  if (party !== undefined && !leads && party.leaderId !== 0 && party.leaderId !== id && readers.entities.alive(party.leaderId) && ctx.shown(party.leaderId)) {
    row('leader', creatureSpan(ctx, party.leaderId));
  }
  // 18 § Great beasts: one let be is no foe yet.
  const state = [hostile.quiet === true ? quietWords(ctx, party) : strings.get('ui.look.hostile.hostile')];
  if (hostile.breakingDoorId !== 0) state.push(strings.get('ui.look.hostile.door'));
  const carries = party !== undefined && party.loot.some((item) => (readers.entities.get(item, C.Item)?.carriedBy ?? party.animalCarriers?.[item] ?? 0) === id);
  if (carries) state.push(strings.get('ui.look.hostile.loot'));
  if (hostile.hadEnough !== undefined) state.push(strings.get('ui.look.hostile.fill'));
  if (hostile.nerveLost === true) state.push(strings.get('ui.look.hostile.nerve'));
  row('state', text(state.join(', ')));
  // 13 § Artifacts: "Mirebrow, an iron mace. Its blows do 30% more damage."
  for (const a of carriedArtifacts(strings, ctx.registry, readers, id)) {
    row('carries', [{ text: a.artifact, target: { kind: 'item', id: a.itemId }, gold: true }, { text: `. ${a.lines.join(' ')}` }]);
  }
  return out;
}
