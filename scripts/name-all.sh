#!/usr/bin/env bash
# Throwaway (T-1884): every picture of the page. name-all.sh <folder of the saves> <out folder>; then name-page.py <out folder> <page.html> <crops folder>
S=$1; O=$2; W=today,card,hover,signs,small
nice -n 19 node scripts/name-shots.mjs $O/a $S/s34-su18-the-sappers.deepholm 900 26,48,28 rye $W
nice -n 19 node scripts/name-shots.mjs $O/a $S/s33-su18-the-horde.deepholm 200 24,72,28 horde $W
nice -n 19 node scripts/name-shots.mjs $O/a $S/s24-sp3-ambush.deepholm 0 20,72,28 amb $W
nice -n 19 node scripts/name-shots.mjs $O/h $S/s34-su18-the-sappers.deepholm 900 26,48,28 rye hover 21,52
nice -n 19 node scripts/name-shots.mjs $O/h $S/s33-su18-the-horde.deepholm 200 24,72,28 horde hover 19,80
nice -n 19 node scripts/name-shots.mjs $O/h $S/s24-sp3-ambush.deepholm 0 20,72,28 amb hover 17,77
KEYS=Esc nice -n 19 node scripts/name-shots.mjs $O/a $S/s05-sp15-in-the-farm.deepholm 0 20,47,28 farm $W
KEYS=Esc nice -n 19 node scripts/name-shots.mjs $O/h $S/s05-sp15-in-the-farm.deepholm 0 20,47,28 farm hover 21,45
