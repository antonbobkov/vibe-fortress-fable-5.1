# T-1469 — The ladders, the catapult and the fliers make no sound

**Closed:** 2026-12-22, in 4e3b0a25c.

**Source:** the 2026-12-22 features check (t-features-1222-check): `test/unit/ui/t-features-1222-audio.test.ts` walks every `event:`, `moment:` and `done:` trigger of `03-content/sounds.md`; none names an event of 18 § Siege breakers, ladders and the catapult or of 08 § Fliers · **Severity:** minor (presentation) · **Size:** S · **Needs:** none · **Status:** done

## Why

Audio (26) and the three new features came in the same batch, built side by side, so no sound row plays on any of their events. In view, a catapult's stone (`EngineShot`) striking a granite wall, a wall it breaks (`WallBroken`, which has no row for a ram's break either), a ladder thrown up (`LadderRaised`) or pushed down (`LadderPushed`), and a crag eagle's dive (`FlierSwooped`) are silent; the war horn of the siege's arrival is the only sound a siege makes beyond its blows. The cave bats' flits have no flutter.

## What to do

Rows of `03-content/sounds.md` (a recipe each, no code: an `event:` row is heard in view at the event's `tile` or its creature, 24 § Sound effects):

| Row | Plays on | Sound |
|---|---|---|
| `catapult` | `event:EngineShot` | a wooden thump and creak (low thud, short noise) |
| `stone_strike` | `event:EngineShot.hit=true` | a heavy crack at the face (the event's `tile`) |
| `ladder` | `event:LadderRaised`, `event:LadderPushed` | a wooden clatter (two or three short knocks) |
| `screech` | `event:FlierSwooped` | a high falling cry (tone glide down) |

`FlierSwooped` is announced as an alert and could be a `moment:` instead; keep it `event:` (heard in view) so a bat's nightly bites in a cavern are not heard over the halls. Check each at 4× (T-1165's game-time gap for the catapult and the ladder), then a frame-rate glance with a siege in view.

## Decision

2026-12-22, t-features-1222-check: not done in the check: choosing and voicing new sounds is a design task, and the batch's audio tests pass without them. Left open, with the rows above as the plan.

2026-12-22, t-siege-sounds (built). Twelve rows of `03-content/sounds.md`, 26 § Siege and flier sounds:

- **More rows than the plan.** `ladder` (thrown up), `rungs` (`LadderClimbed`, the first raider over), `timber_fall` (pushed down, dropped, and a smashed catapult), `engine_set` (wound), `catapult` (thrown), `stone_strike` (hit) and `stone_thud` (a miss lands short), `wall_break` (`WallBroken`, a ram's break as a stone's), `screech` (the crag eagle), `bite` (a blood bat), and the `roost` layer's `flutter` and `squeak`. All recipes in the old rows' style (strikes of tone, thud and noise) and level range (14 to 65; the loudest existing are 70).
- **The catapult is heard where it stands.** `EngineShot`'s and `EngineSet`'s `tile` is the face it aims at, `from` the engine; a trigger may now end in `@<field>` to be heard at that field's tile (`event:EngineShot@from`), falling back to the usual place when the event has none. The stone's crack and thud stay at the face. `SOUND_TRIGGER` gained group 8 for it, so `ui`/`ambient` moved to 9/10 (sounds.ts, ambience.ts, the content check); a `moment:` with `@` is a content issue.
- **A blow matched by its attacker's species.** `DamageDealt` has no species, so a creature's field (one ending in `Id`) with a creature row's id for its value matches when that creature (its `Creature.species`, read at the frame) is of that species: `event:DamageDealt.attackerId=blood_bat`. The bite plays over the blow's own `hit`. A `species` value now matches the row's id as well as its number, since `FlierSwooped` carries the id (`CreatureDied` the number).
- **The eagle cries on each dive that lands, not only the first.** 08 emits `FlierSwooped` once a flier (the announced first dive); later dives have no event, so the cry also plays on a blow by a crag eagle (a dive ends at its first blow that lands). A presentation scan for dives starting was passed over as more machinery than a cry needs. Its `Gap` 3000 keeps the two from doubling.
- **Bats as ambience, not events.** A flit is a move (`EntitiesMoved`), and a colony flitting would spend the rate; so a new ambience layer `roost`: the roost bats (a wild flier with a `roost`) in view as a sound in view is heard (`SOUND_LEVELS`, `SOUND_EDGE_TILES`), awake ones 1, sleeping ones `AMBIENCE_ROOST_ASLEEP` 0.3, over `AMBIENCE_ROOST_BATS` 4. Its cues are random in pan as every ambient cue is; the layer reads 08's `wildList` every `AMBIENCE_PLACE_S`. No loop.
- **Game-time gaps.** `ladder`, `rungs`, `catapult`, `stone_strike`, `stone_thud` joined 24's `SOUND_GAME_GAPS` (T-1165), as the plan asked, so 4× does not make a drumroll; `timber_fall`, `wall_break`, the fliers' and `engine_set` are rare enough to keep wall-clock gaps.
- **Pitches under 4 kHz.** The render test draws at 8 kHz, where a partial over 4 kHz is dropped; the squeak (3800 Hz) and the bite (3600 Hz) sit under it.
- Not done: `DoorBroken` has no row either (a ram's or a raider's door), left as it was; the frame-rate glance with a siege in view and the 4× listening check were not run (light-testing week, no browser listening here).

## Progress

2026-12-22, t-siege-sounds: done. Local gates: lint, typecheck, docs:check, strings:check, interface:check, content:check, `test/unit/ui` (396 files) green; ci.yml on the branch head. Sweep: skipped (light-testing week; audio is presentation, world hashes unchanged).
