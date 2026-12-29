# T-1859 — A foe that lies frozen drives the haulers off for days, and nobody ends it

**Source:** [play-test 63](../../reports/audits/2026-12-29-playtest-63.md), finding 2 · **Kind:** fault · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

On Winter 18 of Year 11, at 34 degrees below zero, two goblin snatchers fell to the frost beside the depot: unconscious, blood 100%, pain 120 (save `t33-frozen-thieves`, at (41,46,z32) and (33,39,z33)). They lay there until Spring 1. By 18 § Left behind one lies up to `LEFT_FROST_HOURS` (ten days) before it dies.

In that time every hauler who came within eight tiles ran from the sleeper. The log said it four times ("Three have gone to the work at (49,43,z32), and three have run from a goblin snatcher"), and the job's reason was "10 went, and were driven off". Twenty soldiers at the door did nothing, as the thief was out of their sight. A kill order ended it within two hours.

- A foe that is unconscious frightens nobody: 16 § Threat detection passes it over for a civilian, and a job held `threatened` or turned back by it opens again. It counts again when it wakes.
- Someone ends it, or puts it in a cage if there is one: the nearest soldier on duty goes when the alert is calm and nothing else is about. Or the line of the thief says so: "It lies at (41,46). [k] finishes it."

**Check:** a unit test for each; `t33-frozen-thieves` played on for three days: the corpse is hauled, and the log says nothing of running.
