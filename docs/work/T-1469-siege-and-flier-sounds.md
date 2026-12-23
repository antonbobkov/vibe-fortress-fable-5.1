# T-1469 — The ladders, the catapult and the fliers make no sound

**Source:** the 2026-12-22 features check (t-features-1222-check): `test/unit/ui/t-features-1222-audio.test.ts` walks every `event:`, `moment:` and `done:` trigger of `03-content/sounds.md`; none names an event of 18 § Siege breakers, ladders and the catapult or of 08 § Fliers · **Severity:** minor (presentation) · **Size:** S · **Needs:** none · **Status:** open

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
