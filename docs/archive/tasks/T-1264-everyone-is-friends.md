# T-1264 — In a grown hall everyone is friends with everyone

**Closed:** 2026-12-16, in d85bd8b56.

**Source:** play-test 19 (`reports/audits/2026-12-16-playtest-19.md`, finding 3) · **Size:** M · **Needs:** a design call · **Status:** open

## Why

Friendship comes after `FRIEND_TALKS` (5) talks (10 § Relationships). It never fades and has no limit. In Year 4 at Silverstair (60 to 80 dwarves, nearly all of them idle in one hearth hall), that makes nearly everyone friends:

- Melkorka Veincrown has 67 friends in her data, 12 of them dead. Her Look view lists 55 names in a wall that fills the panel (`reports/audits/2026-12-16-playtest-19/friends-wall.webp`).
- The Thane, Ulrik Bearfist, has 37 friends.
- 36 dwarves still keep dead friends in their data (Look hides them).
- When Helga Ashhold starved, 27 dwarves got "My friend is dead" (−15 to −19). The hall spirit fell 10 points in an hour.

So a friend means little: "Talked with a friend" is the common case, the friends list is too long to read, and each death grieves a third of the hall. A society play-test wants close friends to be a few names worth reading, and a death to hit some dwarves harder than others.

## What to do

Decide which of these to take (any one helps):

- Limit close friends, for example `FRIENDS_MAX` 6–8: a new friend past the limit replaces the one talked to least recently.
- Let friendship fade: a friend not talked to for a season goes back to acquaintance.
- Raise `FRIEND_TALKS` with the hall's size, or count only talks of some length.
- In Look, show the friends as a count plus the closest few ("Friends: 55 · closest Dis Cragsong, Knud Darkheart, …"), with the full list behind a key.

Grief should then fall on a handful of dwarves per death, not dozens.

## Spec

- `docs/02-systems/10-dwarves.md` § Relationships and the tuning table (`FRIEND_TALKS`, any new limit or fade).
- `docs/02-systems/15-happiness-and-morale.md` § grief, if the weights should change with fewer friends.
- `docs/04-implementation/ui-screens/fortress-screen.md` § Inspection panel (the friends line), if the Look change is taken.

## Tests

- Unit: a dwarf at the limit who makes a new friend drops one.
- An Actions probe: at Year 3 with 60 dwarves, the median count of friends is small and a death grieves fewer than 10 dwarves.

## Decision

(2026-12-16, t-friends; the owner's direction through the orchestrator: a small circle of close friends and a wider set of acquaintances, ties that fade, grief by closeness, Look names the close friends and counts the rest.)

- **Closeness is the talk count**, kept as it was in `Relationships.talkCount`; no new field and no save change. A talk adds one, to at most `TALKS_MAX` (8). Every `TALK_FADE_DAYS`th day (7) each closeness falls by one, and one at zero is forgotten. A tie holds on about a talk a week; the closest friend never talked to again is an acquaintance after four fades, 28 days, a season.
- **Close friends are mutual and few**: `FRIENDS_MAX` (5), the spouse aside. A pair at `FRIEND_TALKS` (5) or more becomes friends when each has room, or each one's least close friend is less close than this pair; that friend is dropped on both sides. A friend whose closeness falls under `FRIEND_TALKS` is an acquaintance again. A save from before keeps its closest five at the first fade.
- **Grief needs no new thought**: `friend_died` (−15) now falls only on close friends, at most five and a spouse; `dwarf_died` (−5, everyone) is the light touch on the rest of the hall. The weights are unchanged: in a hall of 80 a death moves the spirit about 5 + 5 × 15 / 80 ≈ 6 points (it was about 10 with 27 grieving), still a dip a player sees on the hearth glyph's hover, and the five who grieve show it in their moods. In a small hall nothing changes much, since most dwarves there have five friends or fewer anyway.
- **A dead friend stays a friend until the tie fades** (or a closer one takes the place), so `buried_friend` and `memorial_placed` still reach the close friends at a burial in the next weeks; no extra cleanup at death.
- **Look**: `Relations friends: A, B, C; 23 acquaintances; grudges: D`, the living close friends closest first, the living acquaintances counted.

Not taken: raising `FRIEND_TALKS` with the hall's size (harder to explain), a full list behind a key (five names need none), a separate acquaintance grief thought (`dwarf_died` already is one).

## Measured

- Play-test 16's save (Silverstair, Year 4, 63 dwarves), played to just past the next fade day in the dev build at 1920 × 1080: before, Melkorka Veincrown had 67 friends, the median dwarf 13 living friends, the most 55; after, she has 5, the median 2, the most 5. Her Look reads "Relations friends: Revna Stonestair, Ulrik Bearfist, Revna Graniteshield, Helga Ashhold, Melkorka Hollowroot; 54 acquaintances" (`out/t-friends-shots/`, before and after, graphics then glyphs).
- A death now grieves at most `FRIENDS_MAX` and a spouse by construction (friendship is mutual and capped), so the work file's probe bound (fewer than 10) holds in any hall; `test/unit/dwarves/t1264-close-friends.test.ts` kills a dwarf who had eight friends before the fade and finds only the kept five with `friend_died`, everyone else with `dwarf_died`.
- World hashes: `test/golden/world-hashes.json` is unchanged. Its runs end at 5000 ticks, before the first fade day (day 7) and before any dwarf could reach a sixth friend, so nothing it hashes moves. Longer runs (scenarios, the sweep) move from the first fade on: closeness falls, friends drop, and the friend-first talk partner choice and the 60/40 relief then part the timelines.

## Progress

- Done on `t-friends`: `src/systems/dwarves/ties.ts` (closeness, the limit, the fade), the talk and the dwarves' day hook call it, Look's relations line, the spec in 10 § Relationships and its tuning rows, 15 § Grief and burial, `fortress-screen.md` § Inspection panel.
- Paired sweep (base run 49894442562 on 0635610e6, change run 49896694020): **pass**, deaths 123.75 → 102.5 (−21.25, −1.35 noises), living 1222.75 → 1242.25 (+19.5, +0.54 noises), deaths rose in 22 seed-shifts and fell in 28. Mood balance unmoved: the seeds' mean mood 63.23 → 63.64, hall spirit Year 1/2/3 +0.19/+0.54/+0.05 (paired means over the 80 seed-shifts). The fall in deaths is at peril 4 (89 → 68); peril 0 and 2 are level.
