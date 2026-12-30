# T-1873 — The harvest fire can be lit on the ground where the dead get up

**Source:** [play-test 64](../../reports/audits/2026-12-29-playtest-64.md) · **Kind:** two rules that do not know of each other · **Severity:** low · **Size:** S · **Needs:** the owner's pick: keep or mend · **Status:** open

On an old battlefield the dead get up at 20:00 every night of autumn. The harvest evening is kept in autumn, at sunset, out of doors. In Year 4 the fire was lit at (59,41,z29), inside the ground of seven restless dead: 4 of 63 dwarves came, 5 were wounded, and the evening was over. In Year 5 the place named was (39,56,z29), well away from them, so it does not happen every year.

The place is the nearest open ground with room for the hall (`dwarves/harvest.ts`, `outside`). It asks about buildings, zones and the sky, not about the dead. Neither the panel nor the line of the day before ("The fire will burn at (59,41,z29), if the sky stays dry") says that they get up there.

**Ways, the owner's pick:**

1. Keep it as a dark joke, and say it the day before: "The fire will burn at (59,41,z29), where the dead get up."
2. Choose ground out of the dead's reach (7 tiles from where they rise) when there is some.

**Check:** a hall on an old battlefield whose nearest open ground is the field. The save of that evening is `out/t-playtest-64-saves/s25-au19-harvest-eve.deepholm`.
