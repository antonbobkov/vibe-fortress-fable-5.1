# T-1908 — A dwarf shut in by forbidden traffic starves, and the log does not say why

**Closed:** 2026-12-31.

**Source:** [the report on thirst](../../../reports/audits/2026-12-31-thirst.md), `three-years-p2-1` days 978 to 984 · **Kind:** fault in the words · **Severity:** medium · **Size:** S · **Needs:** — · **Status:** done 2026-12-31

Forbidden traffic keeps every dwarf out, but the map's labels join both sides of it. So a dwarf whose only way out was forbidden was not "shut in" for the log. It said "Ranulf Boarpick is starving." six days running, and he died with the way open but for the paint.

## What was done

- His line names the forbidden tile, goes there and says what to do: "Ranulf Boarpick is starving: traffic is forbidden at (30,25,z32), the only way to food. Paint it normal: [d], Traffic." The same for thirst. Rules: 24 § Announcements and the log.
- The Units list and his mood call him shut in too.
- The script that plays the halls frees the tile of a wall it takes down to let somebody out, and calls off a wall ordered inside.

No rule of the world changes.

**Tests:** `test/unit/ui/starving-behind-forbidden-traffic.test.ts`, `test/unit/t1876-let-out-of-tunnel.test.ts`.
