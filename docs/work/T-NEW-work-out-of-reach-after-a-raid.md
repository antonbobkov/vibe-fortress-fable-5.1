# T-NEW — After a raid got in, work stays "out of reach" though there is a way

**Source:** long halls, run 53082602539, game `bot:three-years-p1-2:1:9:new` · **Kind:** fault, cause not known · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

Year 9 of one hall in ten. A raid of 20 came on day 954, got in and went home with loot; eight of the hall's people died. From day 957 to day 980 the checker found some 250 jobs that stayed blocked as `unreachable` for more than a day while a way to them was open: 150 harvests, 54 hauls, 20 dead to strip, and a few each of gathering, building and burying. Nothing of the kind was found in the other nine halls, nor in this hall without the change of T-1910, where no dwarf died.

T-1910 does not touch the retries; it only led this hall to another Year 9. The cause was not looked for.

**First step:** play the game to day 957 and see why the retry does not open these jobs: the alert, a shut door, or a failed walk that is remembered too long (`checkBlockedPaths` in `test/scenarios/invariants.ts` tells them).
