# T-1802 — A runner to those abroad

**Source:** [play-test 58](../../reports/audits/2026-12-27-playtest-58.md), finding 5 · **Kind:** idea · **Severity:** to decide · **Size:** M · **Needs:** nothing (1 picked for now by the orchestrator; the rest waits for the owner) · **Status:** open

## What was seen

A horde came on Spring 15, Year 5, while all eleven soldiers and the medic were abroad to free two captives. Twelve of twelve at home died in three days. The raiders left in the hour when a runner of ours came in: "Wind's Rib is taken". The party had known nothing, and no line at home had mentioned them.

## Why it is a question

It was the best story of the play-test because they did not know. But the player could only look on, and the game did not say that it had thought of it.

## Ideas

1. **A line only.** With the warning: "Eleven of ours are at Wind's Rib, and know nothing of this. They are due on the 19th."
2. **A runner.** `[r]` sends one dwarf after them. He may be caught, he takes the days of the road, and the party turns back with its work undone; the captives' hope is spent for it.
3. **They hear of it by themselves**, and grumble if they were not called.

**My pick: 1 now, 2 if the owner likes it.** The choice must cost something, or it is only a button.

## How to reproduce

`b10-sp15-horde-nobody-home` in the main checkout's `out/t-playtest-58-saves/`.

## Built: idea 1

Each warning (a raid, a siege, a great beast) given while a party of ours is out ends with who is not there. On `b10`: "A horde of goblin raiders has been seen at the northern edge. They will come tomorrow. 12 of ours are away at Wind's Rib, and know nothing of this. They are due on 19 Spring." Once their runner has told that it is done they are "on the way home from Wind's Rib"; once they are late, "Nobody knows when they will be back." Nothing is said of a party that waits in the hills: it knows.

An enemy who comes with no warning has no such line.

**Open, for the owner:** idea 2, the runner, and idea 3.
