# T-1264 — In a grown hall everyone is friends with everyone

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
