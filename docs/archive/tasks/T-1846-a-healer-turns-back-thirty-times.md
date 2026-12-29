# T-1846 A healer turns back from the same patient thirty times in a day

**Closed:** 2026-12-28.

**Source:** the week's sweep, 2026-12-28 ([report](../../../reports/audits/2026-12-28-week-sweep.md)): random play of daily life on three seeds: 7104 (day 500, 32 times), 7106 (day 344, 31 times) and 7002 on older code (26 times). `DAYS_SEEDS=7106 DAYS_DAYS=160 npx vitest run -c vitest.perf.config.ts test/perf/t_review_days_probe.test.ts`; on newer code the days may run otherwise.

With a foe about, a dwarf takes up `stop_bleeding`, lays it down as `threatened`, and takes it up again, about every forty ticks for a day. Whether the patient could have been reached, and what became of it, was not looked at.

## Done when

- It is known what sets the job free again while the foe still stands there, and whether patients die of it.
- A healer either goes through with it or leaves it until the foe has moved.
- A test for the case found.

## Found and done

- No healer walked: the claim itself failed. The bandage lay past the raiders (17 § *Supplies in a raid*), the retry (every 20 ticks for a bandage) asked only whether one lay clear of the one hostile the job remembered, opened the job, and the next claim blocked it again. The claim goes to whoever is nearest to the bandage, also when he has no way to it, so another who had one was not asked, and each was called off his work for nothing.
- Patients die while it goes on. In six random halls (866 days in all; seeds 7002, 7006, 7017, 7104 to 7106) 122 dwarves whose bandaging had failed so bled to death and 71 were killed; 22 were bandaged after all. How many of them the loop itself cost is not known: after one carer's flight nobody is to run past the foe for a bandage (17), and that rule stands.
- The same path held crafts, builds, splints, soap and food, so the mend is for every job blocked `threatened` for want of an input (11 § Blocking and retry, *To whom it opens*).
- The same halls with the mend (their days run otherwise after the first claim that differs): the most failed claims for one bandage fell from 36 to 6, and all failed claims for a foe in the five of them played again from 1,127 to 439. What is left is about one a flight.
