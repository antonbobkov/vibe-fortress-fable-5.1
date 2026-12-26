# T-1722 — Small lines from play-test 49

**Source:** [play-test 49](../../reports/audits/2026-12-26-playtest-49.md), finding 11 · **Kind:** faults, small · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

**Of raids**
1. "Our raid is home: a troll's troll heartstone", and on the send screen "troll's troll heartstones". The item is "troll's heartstone" and its material "troll heartstone" (`docs/03-content/items.md`, `materials.md`).
2. A cave with nobody in it: "A runner has come: the place is taken. Hurt: 0. Dead: 0."
3. One scout who is late: "has not come to the muster … The others wait one more day". There are no others. Then: "Our raid on a lair is called off: the hall needs its fighters at home", for one unarmed dwarf.
4. "Eight goblin warriors held the place", and there were 14: a captain, four archers and a hexer are not named.
5. "Our linen bag, our linen bag, our linen bag and more"; "Our leather leather jerkin".
6. "Mustering at the depot", which had been burnt to the ground.
7. "The rime wyrm's lair, a lair, held by a rime wyrm."
8. "Has a foe in sight" holds four of ten back at the muster. The foes are cave crawlers in a cavern ten levels below.
9. **A sack that goes to an empty camp.** Rust's Spite was taken on Autumn 20. On Autumn 24 a thief's sack "went to Rust's Spite". The place counts as emptied only when the party is home (`road.ts`, near line 592), here on Autumn 25. It is fair that the hall does not know yet, but the goods lie there for the rest of the year.
10. Three counts of one theft: "47 raiders fled with 150 goods", the book "and 304 other things", the panel "and 5 other things".

**Of the hall**

11. The midwinter feast says "a seat for everyone" and not how many came. In Year 4 it was 14 of 65: 19 slept, and most of the others were in the cavern, ten levels below. In Year 5 it was 41 of 73, and the hall was full. The event has the number (`came`). "Fourteen came, and drank for sixty-five" would be a good line.
12. A feast to remember "brings more newcomers then". None came that spring: the spirit was 54 where 55 is asked. Say so on the morning after, or let the feast count for that one point.
13. "The bog body: 3 of 4 buried" comes back as an alert for a year. The last piece needs a coffin built by hand, and the alert does not say that.
14. A pack mule starves within a day in a land of snow. Say so where it is bought or ordered.
15. "2 coffins stand empty where no one can reach, the first at (72,62,z32)" does not say that it is other coffins that shut the way.

**Done, 11 to 15** (branch t-hall-49); 1 to 10 are left:

- 11: "The midwinter feast: 285 drinks, 65 good meals, and a seat for everyone. 14 came, and drank for 65." From half the hall on, "41 of 65 came."
- 12: in the spring after a great feast newcomers ask 5 less spirit, 50 for 55 (21 § Evaluation). The Population panel and the skip's line give the figure that was asked.
- 13: the mere's lines and the Threats panel add "No coffin stands free: build one [b]."
- 14: "A mule lives on grass, and ours lies under snow: it would starve before the thaw." (in that hall 7,742 tiles of grass, all of them under snow in Spring and again in Autumn), when one is taken at the depot and when one is asked for in Civilizations.
- 15: "… the first at (72,62,z32): the coffin at (71,62,z32) stands in the way in."

## Done when

Each is mended or struck from this list with a reason.
