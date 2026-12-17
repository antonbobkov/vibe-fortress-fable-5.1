# T-1263 — Mood's Helps lines miss the real cause: the Hearth alert and the stench

**Closed:** 2026-12-16, in 4208a036f.

**Source:** play-test 19 (`reports/audits/2026-12-16-playtest-19.md`, finding 2) · **Size:** S · **Needs:** — · **Status:** open

## Why

Mood is where a player goes to learn why the hall is unhappy. Twice in this play-test its `Helps:` lines sent me the wrong way or nowhere.

**Under the Hearth alert.** At Silverstair (72 dwarves) I left the Hearth alert on for six days. The hall spirit fell from 63 to 49–52, with up to 17 Unhappy and 3 Miserable. The top thoughts were "−4 Nothing lifts my spirits." ×63 and "−4 I have nothing to do." ×62. Their Helps lines read "a hearth hall to visit; fine meals" and "work: dig, chop or order goods; or a squad on Train" (`reports/audits/2026-12-16-playtest-19/mood-under-alert.webp`). The hall had a hearth hall, fine meals and plenty of work. The real cause was that every civilian was in shelter. Nothing in Mood names the alert. Lowering it to Calm brought the spirit back to 62–65 within a day. The red map edge does show an alert is on, but it does not tie it to the mood.

**The stench.** The lowest-mood dwarf in the hall was the Thane, Ulrik Bearfist (45), whose strongest thought was "−10 The stench is unbearable." from rotten crops in a farm plot. Mood gives it no Helps line (panels.md lists none for `in_miasma`: "Another thought says nothing."). The log did say "Miasma spreads from 4 rotten sweetroot in Farm plot #12.", but Mood does not point there (`reports/audits/2026-12-16-playtest-19/mood-stench.webp`).

## What to do

- While the alert is Watch or Hearth, the Helps lines of `restless`, `bored` and `lonely` lead with the alert: "the alert keeps civilians in shelter: [m] [1] Calm". After that the usual remedy, if room allows.
- Give `in_miasma` a Helps line naming the source when 07/13 know it: "clear the rot: 4 rotten sweetroot in Farm plot #12", or in general "clear rotten food and corpses; miasma spreads from them".
- Keep the other Helps lines as they are.

## Spec

- `docs/04-implementation/ui-screens/panels.md` § Mood: the alert variant of the three Helps lines and the new `in_miasma` line (`ui.mood.helps.in_miasma`, `ui.mood.helps_alert`).

## Tests

- Unit: with the alert at Hearth, the summary's `restless` Helps line names the alert; at Calm it does not.
- Unit: a dwarf whose strongest negative thought is `in_miasma` gets a Helps line.
