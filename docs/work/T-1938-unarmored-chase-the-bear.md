# T-1938 — Two who should keep the post run at the bear they see

**Source:** [faults in the hall](../../reports/audits/2027-01-01-faults-in-the-hall.md) · **Kind:** fault · **Severity:** medium · **Size:** S · **Needs:** the beast arenas · **Status:** open

## What happens

A squad that goes by itself for a beast at one of ours leaves behind whoever has no weapon or no metal on the body: he keeps the post (16 § Squads, *A beast at one of ours*;
`keepsPost` in `combat/squads.ts`). But his stance is *pursue*, and a soldier on *pursue* goes for any foe he sees. So when the beast is in sight of the post, he runs at it
with the rest, in his shirt.

In a scripted yard (five spears at a post, three in steel and two with no armor, all skill 10) a bear that attacked a dwarf 9 tiles from the post was set upon by all five,
the two with no armor level with the others. With the dwarf 22 tiles off the two stayed. The squad's page said "kill: a bear (2 stay at the post)" both times; now it
counts only those who do stay.

## Proposal

While his squad is out for a beast by itself, one who keeps the post goes for that beast only when it comes for him or is at arm's length, as a soldier on *hold* does; any
other foe he meets as before. That is one more condition where a member of the squad takes a target (`stepSquads`), and no new state.

It is not done here because it changes who fights: three against a pack where five were may lose more than it saves. The squad's count of who goes (`beast-aid.ts`) leaves the
two out already, so it never relied on them.

## Done when

- A test: the bear in sight of the post and busy with another, the two with no armor stay where they are; it turns on one of them, and he fights.
- The beast arenas (bear, wolves, a pack) lose no more dwarves than before, with the interval.
- A paired sweep shows no change in deaths by beasts.

## Progress

- **Built on `t-loose-ends`** (not in the spec yet): `combat/keep-post.ts`, one condition where a member takes a target. Who keeps the post leaves the beast his squad went for alone, until it goes for
  him or for another who keeps the post, or he can strike it from where he stands. Any other foe he meets as before.
- **Written down before the runs.** `t1916_beast_arena`, arms `chase` (he runs at it, as now) and `new`, 300 fights a row and arm, the same seeds. Four kinds: a bear, a crocodile, two wolves, a pack of
  four; for each six squads of five at a post 6 to 11 tiles from the one attacked, two or three of them without the armor for it. What counts is all the dead of a fight, soldiers and workers.
  The interval draws rows and, in each row, fights. **It goes in** if the change over all rows is not above +0.01 and the interval of no kind of beast lies wholly above 0.
  Else the rule stays as it is, and the spec and the squad's page say so.
