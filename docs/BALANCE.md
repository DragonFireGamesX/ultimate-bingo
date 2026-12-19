# Talent balance report (1.0.5, 19 Dec 2026)

**How it was tested:** `node tools/sim.js --matrix --games 30000` plays the real game engine:
324 setups (every talent at every level alone, in 1/2/4-card Classic and on the Big Board, plus all-maxed loadouts).
Player level 1, auto-daub, abilities used as soon as there is energy, and sensible choices
(Sleight / Chain / Line Blast aim for the squares closest to a bingo, Peek buries the least useful ball).
"Old" = 1.0.4 (`docs/sim-results-1.0.4.json`, 100,000 games per setup). New raw numbers: `docs/sim-results-1.0.5.json`.

Baseline with no talents (four corners included): 1 card 0.84, 2 cards 1.67, 4 cards 3.36, Big Board 0.34 bingos a game.

## What changed in 1.0.5

| Talent | Change |
|---|---|
| Energy | Per daubed number: 10% with 1 card, 7% with 2 cards, 5% with 4 cards and the Big Board |
| Peek | See the next 1/2/3/4/5 balls and send one of them to the bottom of the pile |
| Sleight of Hand | Refund chance 20/35/50% at L2-4; L5 = two swaps + 20% refund |
| Meteor | Chance halved: 0.5 / 0.75 / 1 / 1.25 / 1.5% |
| Bomb | **1 bomb per use** (was 2), 6-draw fuse so it always goes off; shrapnel L3 1, L4 2, L5 4 |
| Line Blast | Goes off straight away on a square you pick; random direction; 1/2/3 each side, L4-5 two blasts (2 / 3 each side) |
| Lucky Purse | Always +1 coin square per card per level (L5 = 8) |
| Coin Magnet | 5 draws; pulled coins pay x2 / x2.5 / x3 / x3.5 / x4 |
| Big Board | Extra Balls x5 (+5 to +25), Redraw x3 |

Tuning notes from the simulator:
- **Bomb with 2 bombs and a fuse was far too strong** (L5 +12.7 bingos on 4 cards, more than any talent), so it plants 1 bomb. That keeps L5 where it was (+6.1) with a smooth climb from L1.
- **Choosing Line Blast's direction on a square you pick was too strong** (L2 alone matched maxed Chain Reaction), because you can always finish a nearly complete line. With a random direction it now sits level with Chain Reaction.
- **Sleight L5 with a 50% refund jumped to +10**, so L5 keeps a 20% refund instead.
- **Coin Magnet lasting longer did nothing** (coin squares run out within 5 draws), so its levels raise the payout instead.

### Extra bingos per game (4 cards), level 1 -> 5, new (old in brackets)

| Talent | L1 | L2 | L3 | L4 | L5 | 1 card L5 | Big Board L5 |
|---|---|---|---|---|---|---|---|
| Sleight of Hand | 2.9 (2.8) | 3.5 (3.7) | 4.3 (5.4) | 5.3 (9.5) | 6.6 (5.4) | 2.2 (0.8) | 3.99 (3.29) |
| Wild Daub | 2.3 (2.3) | 3.7 (3.7) | 5.1 (5.1) | 6.6 (6.6) | 8.1 (8.1) | 6.3 (2.3) | 2.77 (2.79) |
| Bomb | 1.9 (0.9) | 2.6 (1.4) | 4.3 (2.1) | 4.9 (4.2) | 6.1 (6.2) | 4.0 (0.0) | 1.41 (5.56) |
| Chain Reaction | 1.4 (1.4) | 2.5 (2.5) | 3.4 (3.5) | 4.3 (4.3) | 5.1 (5.1) | 1.6 (0.2) | 2.66 (2.65) |
| Line Blast | 1.3 (0.7) | 2.2 (0.9) | 2.6 (1.5) | 4.3 (1.7) | 5.1 (2.4) | 1.7 (0.1) | 2.13 (0.47) |
| Lightning Storm | 1.4 (1.4) | 2.0 (2.0) | 2.5 (2.5) | 3.2 (3.2) | 3.9 (3.9) | 2.9 (0.0) | 1.12 (1.11) |
| Meteor | 1.1 (2.2) | 1.7 (3.3) | 2.2 (4.3) | 2.8 (5.2) | 3.3 (6.1) | 0.8 (1.6) | 0.74 (1.72) |
| Peek | 0.3 (-0.0) | 1.0 (0.0) | 1.3 (0.0) | 1.5 (0.0) | 1.6 (-0.0) | 0.2 (-0.0) | 0.17 (-0.00) |
| Extra Balls | 0.3 (0.3) | 0.6 (0.6) | 1.0 (0.9) | 1.3 (1.3) | 1.7 (1.7) | 0.4 (0.4) | 0.51 (0.07) |
| Redraw | 0.3 (0.3) | 0.4 (0.4) | 0.6 (0.6) | 0.8 (0.8) | 0.9 (0.9) | 0.2 (0.2) | 0.14 (0.04) |

### Extra coins per game at L5, new (old)

| Talent | 1 card | 4 cards | Big Board |
|---|---|---|---|
| Golden Ball | 139 (139) | 553 (556) | 169 (171) |
| Midas Touch | 83 (34) | 392 (391) | 2356 (2346) |
| Coin Magnet | 73 (5) | 321 (125) | 234 (80) |
| Patience Pays | 28 (-0) | 248 (249) | 2181 (2161) |
| Lucky Purse | 28 (8) | 112 (34) | 112 (39) |

### All talents maxed, best loadout (Wild + Lightning + Bomb + Chain)

| Mode | New | Old |
|---|---|---|
| 1 card | 9.3 | 5.9 |
| 2 cards | 13.5 | 11.6 |
| 4 cards | 21.5 | 23.7 |
| Big Board | 10.4 | 7.4 |

## Still worth watching

- Wild Daub is the strongest all-round talent (+8.1 on 4 cards, +6.3 on 1 card at L5). Fine as a 50% ability, but it's the obvious pick.
- Peek levels 3-5 add little over level 2 (seeing more balls rarely gives a better one to bury).
- Lucky Purse is still the weakest coin talent (coin squares only pay 10 in Classic).
- The Big Board with everything maxed rose from 7.4 to 10.4 bingos a game (mainly Line Blast and Extra Balls), and four corners make up most of its bingos.

Re-run any of this with `tools/sim.js` before changing numbers.
