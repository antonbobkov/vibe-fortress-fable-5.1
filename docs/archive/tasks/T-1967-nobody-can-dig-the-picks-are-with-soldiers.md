# T-1967 — All digging stands still when the picks are with the soldiers, and nothing says so

**Closed:** 2027-01-01.

**Source:** [play-test 77](../../../reports/audits/2027-01-02-playtest-77.md) · **Kind:** fault, text · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** done

From the middle of Autumn to the end of Winter in Year 2 nobody dug: 46 days. The hall had two picks. One went with Nanna, who was drafted with it in her hands, the other with Torvald, also a soldier. A stair and three digs stood open, 35 more behind them.

Jobs said at its head "Nothing is stuck". The row said "open 46 days", and only when chosen: "all 2 picks are with dwarves who cannot use them now (Torvald Pinesong, on duty with a squad, and others). Make another, or wait for one to come back." Those are the right words, where nobody looks. The Military page says "Torvald Pinesong keeps one of our 2 picks", and that does not sound like trouble. No line in the log. The hall looked busy, so I did not ask.

**Proposed:**

1. Dig jobs that have waited a day for a pick count as stuck in the head of Jobs, with the reason: "No pick is free: 2 are with soldiers."
2. One line in the log after three days, once a season: "Nobody can dig: both picks are with soldiers. Make another [o]." The same for the last axe and the trees.

**Done when:** a hall whose only pick is with a soldier says so in the log and at the head of Jobs, and one with a free pick does not; unit test and a scenario. New words wait for the owner's page of texts.

The save: `out/t-playtest-77-saves/y3-1-spring.deepholm`.

## Progress

Done, without a change to who holds a tool.

- **The rule today:** a soldier whose labor for the tool is off puts it down. One whose mining or woodcutting is on keeps it in his hands, on duty or off, because a squad goes on and off duty and a tool put down each shift cost lives when it was measured (11 § Assignment, 16 § Equipment). That is a choice and no slip, so it stands. In the play-test both soldiers with picks still had mining on.
- **What a player sees:** Jobs puts such a dig among the stuck ones ("no free pick") and its head says "No pick is free. 2 are with soldiers. Make a pick [o], or set their squad to Off [m]." After three days an alert says so with "Nobody can dig." in front, once a season. The same for the last axe.
- **Code:** `src/ui/tool-out.ts`, `src/ui/panels/jobs.ts`. **Test:** `test/unit/ui/t1967-tools-with-soldiers.test.ts`.
