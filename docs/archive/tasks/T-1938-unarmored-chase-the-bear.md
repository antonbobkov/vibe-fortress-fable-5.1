# T-1938 — Two who should keep the post run at the bear they see

**Closed:** 2027-01-01.

**Source:** [faults in the hall](../../../reports/audits/2027-01-01-faults-in-the-hall.md) · **Kind:** fault · **Severity:** medium · **Size:** S · **Needs:** the beast arenas · **Status:** done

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

- **Built at `7ae9933d2`, measured and taken out again**: `combat/keep-post.ts`, one condition where a member takes a target. Who keeps the post leaves the beast his squad went for alone, until it goes for
  him or for another who keeps the post, or he can strike it from where he stands. Any other foe he meets as before.
- **Written down before the runs.** `t1916_beast_arena`, arms `chase` (he runs at it, as now) and `new`, 300 fights a row and arm, the same seeds. Four kinds: a bear, a crocodile, two wolves, a pack of
  four; for each six squads of five at a post 6 to 11 tiles from the one attacked, two or three of them without the armor for it. What counts is all the dead of a fight, soldiers and workers.
  The interval draws rows and, in each row, fights. **It goes in** if the change over all rows is not above +0.01 and the interval of no kind of beast lies wholly above 0.
  Else the rule stays as it is, and the spec and the squad's page say so.
- **What the arena says** (run 53125318146, 7,200 pairs). All dead of a fight, with him at the beast and with him at the post: 1.033 and 1.041, +0.008 (-0.012 to +0.028). By beast: bear +0.014 (0.000 to
  +0.029), **crocodile +0.060 (+0.027 to +0.098)**, two wolves +0.006 (-0.005 to +0.018), a pack of four -0.048 (-0.076 to -0.022). Those who stay no longer die (0.032 to 0.001), and as many more of the
  others do (0.013 to 0.046), for they fight with fewer. So by what was written down it does not go in: the rule stays. The spec says so (16 § Squads), and the squad's page says "kill: a bear (2 poorly
  armored go too)" where it said nothing of them.
- **Left as an idea, not proven:** to keep him at the post against a pack alone. It is a look back at one of four rows, and would want fights of its own.
- **Who goes for a pack** (a remark in the report on the fights). Shown: with one wolf of two dead on the way, those in mail alone set out after the others. Mended: it is settled as the squad sets out
  (`Squad.beastAid.pack`). **Written down before the run:** the same arena, arms `loose` and `new`, two to four wolves at 20 and 25 tiles, three in full armor and two in mail, 300 fights a row. It stays
  in unless the interval of all dead lies wholly above 0.
- **What the pack arena says** (run 53127785460, 1,800 pairs, the squad went in every one): all dead 1.012 to 1.008, -0.004 (-0.008 to -0.001), all of it those of the post who no longer set out late; 24
  pairs differ at all. It stays in.
- **The other two remarks of that report.** *A guard who keeps the post is no guard for what stops the game*: true, mended in `atPost` (`ui/fight-watch.ts`; 24 § Announcements and the log), test in
  `t1889-one-stop-for-a-fight.test.ts`. *After a load a second door stops the game again*: true and meant, 24 says so in as many words; left, and held by a test there.
