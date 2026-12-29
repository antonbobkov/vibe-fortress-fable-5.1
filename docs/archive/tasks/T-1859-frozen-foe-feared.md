# T-1859 — A foe that lies frozen drives the haulers off for days, and nobody ends it

**Closed:** 2026-12-29.

**Source:** [play-test 63](../../../reports/audits/2026-12-29-playtest-63.md), finding 2 · **Kind:** fault · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** done

On Winter 18 of Year 11, at 34 degrees below zero, two goblin snatchers fell to the frost beside the depot: unconscious, blood 100%, pain 120 (save `t33-frozen-thieves`, at (41,46,z32) and (33,39,z33)). They lay there until Spring 1. By 18 § Left behind one lies up to `LEFT_FROST_HOURS` (ten days) before it dies.

In that time every hauler who came within eight tiles ran from the sleeper. The log said it four times ("Three have gone to the work at (49,43,z32), and three have run from a goblin snatcher"), and the job's reason was "10 went, and were driven off". Twenty soldiers at the door did nothing, as the thief was out of their sight. A kill order ended it within two hours.

- A foe that is unconscious frightens nobody: 16 § Threat detection passes it over for a civilian, and a job held `threatened` or turned back by it opens again. It counts again when it wakes.
- Someone ends it, or puts it in a cage if there is one: the nearest soldier on duty goes when the alert is calm and nothing else is about. Or the line of the thief says so: "It lies at (41,46). [k] finishes it."

**Check:** a unit test for each; `t33-frozen-thieves` played on for three days: the corpse is hauled, and the log says nothing of running.

## What was done

2026-12-29, branch `t-hearth-helps`.

- Whoever lies senseless frightens no dwarf until he wakes (16 § Threat detection): nobody runs, who ran goes back to work, his place is no foe's ground for food, drink and care, and a job held `threatened` for him opens at its next look. It holds for every foe, a beast in a cavern too. A war animal still goes for him, and a civilian he had caught may end him.
- At a calm alert the nearest soldier on duty goes and ends him (16 § Squads, *One that lies senseless*, `combat/finish.ts`): a raider or a thief, within 60 tiles, when no other of a party is on his feet. Not a great beast, not one in hiding, not a squad on hold or with an order.
- No cage: nothing in the game carries a foe who lies there to a cage, so that would be a new job. The soldier was the smaller of the two.
- `t33-frozen-thieves` played on for three days: the thief at (41,46) is dead after 294 ticks (six hours), nobody ran, no job was turned back. The other, on the hill at (33,39,z33), had never been seen; he is still hidden and lies there as before.
- Tests: `test/unit/combat/t1859-senseless-foe.test.ts`; `test/unit/t135-medics-under-hearth.test.ts` now also has the medic come once the wolf by her patient lies senseless. Not measured over whole halls: there is no sweep base on this code yet.
