# T-839 — Marksdwarves shoot the ram crew

**Source:** T-822 (the purposeful ram), its arena · **Size:** S · **Needs:** T-822 · **Status:** open

## Why

The design's answer to the ram is "a kill corridor with fortifications: the ram crew are big, slow and unarmoured. Kill one of the crew and the ram is dropped." In T-822's ram arena two Skilled marksdwarves in iron, each behind a fortification two tiles from an iron gate, never hurt the crew in 24 sieges: 16's targeting has them shoot the nearest foe (the siege's archers, who shoot back), 43 of the 48 fell, and the gate broke in 22 (the other two sieges broke on morale). A player cannot tell a squad to shoot the ram.

## What to do

- Decide how a player reaches the crew: a squad's kill order on a creature already exists or not (16 § Squads); if not, a target preference for ranged squads that favours a breaker at work (`Hostile.breakingDoorId` set), or a "shoot the ram" order.
- Re-run the ram arena's `iron+marks` variant (`T822_ARENA=1 T822_KINDS=iron+marks`, `test/perf/t822_ram_arena.test.ts`) and report the crew's deaths and the gates broken.

## Decisions made in the work

- **A default preference, not a new order.** A squad's kill order on a creature already exists (16 § Squads; 24's military panel: kill, click a creature) and works on a ram's crew as on anything else, but a player has to know to give it, and to give it again for the second trollkin. Archers on a gatehouse that shoot the men battering the gate are what a player expects without being told, so the rule is 16's targeting: a soldier with no kill order whose launcher has ammunition for it shoots first the nearest breaker in its range and line of fire from where it stands, and leaves for it a held target that is no breaker and does not stand beside it (a foe at arm's length is fought). No new UI, no new command; the kill order still comes first.
- **A breaker is one at work or one of a breaker role.** `Hostile.breakingDoorId` set (any hostile breaking a door, a plain trollkin by chance included), or a member of a role in its party's `Party.breakers` (the ram's crew while they carry it, on the way to the face too; T-823's picklock once spotted). The crew at work alone was not enough: in the arena's ring the fortifications sit in the gate's own wall two tiles aside, and no line of fire reaches the crew's stands from behind them (the ray passes the wall beside the gate), so the marksdwarves can hit the crew only on its way in. Stealthed, unconscious and caged breakers are none. A channel's bolt does not look for one (its rule needs a target to cost a cast; marksdwarves are the case).
- **The crew carry the ram unarmoured.** The design says "the ram crew are big, slow and unarmoured", and 19 already said "two trollkin with no armour", but T-822 gave the pair a warrior's kit: at gear tier 4 a steel helm, mail, greaves and a shield 70% of the time. Bolts from Skilled marksdwarves took some 60 blood a hit off a trollkin's 1,500, and no crew member fell in 24 sieges, whatever they aimed at. The kit is still rolled with the same draws (so the party's other members draw as before), but the crew are given none of its armour and no shield; they keep the weapon.
- **What dropping the ram does not do is a follow-up.** At a door, the crew's survivor goes on breaking it at the door's own rate, as every breaker does since T-822, so in the arena a dropped ram saved no gate. That is 14's rule for every breaker, and changing it moves every raid's trollkin, so it is [T-NEW-dropped-ram-door](T-NEW-dropped-ram-door.md); the spec now says so (18, 19).
- **24 is unchanged.** The rule needs no panel or key: the kill order and its pick (24's map cursor) already reach a creature, the Threats panel's "Ram at the north door" line stays a line, and the look panel already shows a hostile "breaking a door".
