# T-1653 — Our raids: the panel, the far map, the send screen

**Closed:** 2026-12-25.

**Source:** [the dwarf raids, detailed](../../../reports/designs/2026-12-24-dwarf-raids-detailed.html) · **Severity:** feature · **Size:** L · **Needs:** T-1646, T-1648 · **Status:** open

## What to do

§ 2, § 5.2, § 6. The panel on [r] with Places and Away, the far map, the send screen; thoughts, log lines.

## Done when

A player who has read nothing sends a raid and knows what they risk.

## Progress

Built: the marks of the eight kinds, the far map, the panel on one page, the send screen, both confirmations, keys, docs, tests (`t1653-far-map`, `t1653-send`). The real trials and the real road run under them: a raid was sent from a played save, came home and is told of in the panel.

Left for others, each with a place ready:

- What came home (T-1650): the panel tells who came home, not what they brought.
- The tales (T-1651): `drawTales` in `src/ui/panels/sorties.ts` shows the last three as two lines each; opening one and "all the tales" are not there, nor a key for them.
- The far map can draw a party on the road (`FarMapFrame.party`), and no screen fills it in yet.

## Changed from the design

- The trials go to 48, so the lamps are small, in rows of 16 and sorted by how they ended, where the design has twelve words.
- The way in is chosen for the player: storm where half the squad or more wear metal, else sneak. The design opens with sneak for everybody.
- "Loud" stands at a member's name for a sneak only.
- The refusal for `winter_closed` says why ("They would be on the road in winter."), the ones for supplies say what the hall keeps back.
- Scouts have no red box: the design says no scout is ever harmed.
- The confirmation of an artifact does not name the holders ("in a goblin's hands"): caves have none.
- After sending from the far map, the map closes too, so that the player sees the party in the panel.
- Captives, the two confirmations about peoples, and gates belong to later kinds of place and are not drawn.

## Played as someone who has read nothing

Save `05-ravens` (year 3, 46 grown dwarves), with two caves told to the hall by hand, from the panel to the party's return. Where I hesitated:

1. `Enter` on a place that is only a rumour said "send" and opened scouts. It now says "send scouts".
2. After sending from the far map I was back on the map and did not know whether they had gone. The map now closes.
3. "loud" beside every name in a storm read as a fault to mend. It is now shown for a sneak alone.
4. "None lost, but one in 16 may be" read as a chance of one in 16. The words now say what the tries cannot show.
5. "Likely home: nothing" under 48 won fights: is the raid for nothing? The first build I played had no goods in its fights; with the small map's goods merged the line names them.
6. Not mended: the log said "Ravens gather at the western edge" and the screen let the squad go, with only "Goblin raiders may come here while they are away". When the party was due home the status row counted 7 people where there had been 51. Nobody was at the keys, and I did not look into what killed them. The rule (`threatNear`) let the order through with the ravens there; whether the screen should name them is for the rule's owner.
7. Not mended: which goods are worth the trip. The panel marks a place that holds what the hall lacks; where none does, nothing says that horns and bones are a poor trade for 21 days.
