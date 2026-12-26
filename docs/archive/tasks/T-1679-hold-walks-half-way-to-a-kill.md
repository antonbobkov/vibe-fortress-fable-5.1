# T-1679 — A squad on hold walks half way to a kill and stands there

**Closed:** 2026-12-25.

**Source:** [whole halls under the newest rules](../../../reports/audits/2026-12-25-newest-rules-sweep.md) · **Severity:** minor · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A squad on `hold`, stationed in the halls and ordered to kill a giant cave spider in the cavern below. The Military panel says it is on hold and does not go for the spider. It goes all the same: each soldier leaves his post, walks down the well shaft until the spider is in sight, and stands there with the spider as his target, without a blow, except when he goes up to eat and sleep. In `three-years-p4-3` at shift 50 the whole squad stood so from day 262 to day 308.

Nobody is at the post meanwhile, which is what the player set `hold` for.

It is old: the build before the rules of 12-24 does the same (`three-years-p4-2` at shift 75, day 194 to the end).

## Cause

`stepSquads` (`src/systems/combat/squads.ts`), the branch "Kill order takes precedence": a target out of perception is walked toward whatever the stance. Once it is in perception it becomes the target, and the attack step (`src/systems/combat/index.ts`) does not walk a soldier on `hold` to a target. `fixedPost` gives no post under a kill order, so he does not go back either.

## Reproduction

`gh workflow run measure.yml --ref <branch> -f suite=cases -f file=test/perf/newest_rules_halls.test.ts -f cases='["THREE_YEARS_STANCE=hold RULES_TRACE=1 HALLS=new:p4-3@50"]'`, then the `[rules_trace]` lines of the hall's log from day 262. As played in run 51847161258, on 153a51545. Later rules may move the hall's story; a unit test with a stationed squad on `hold` and a kill order 30 tiles away shows it as well.

## What to do

On `hold`, a kill order whose creature the soldier cannot strike from where he stands leaves him to his post: `station`, patrol or barracks, as if the order were not there. He strikes or shoots it once it comes within reach. The order stays in the queue, and `[i]` pursue lets the squad go, as the panel already says. 16 § Squads says today that under a kill order he "waits where he stands"; change that line.

Mind closing up and To the rescue (T-1660), which do not hold under a kill order for the same reason (no post).

## Done when

The squad stays at its post, the panel's line is true, and the hold arm of `hold_or_pursue_arena` is no worse.
