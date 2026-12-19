# Talent balance report (1.0.4, 19 Dec 2026)

**How it was tested:** `node tools/sim.js --matrix --games 100000` plays the real game engine.
324 setups (every talent at every level, alone, in each mode, plus four all-maxed loadouts),
100,000 games each in Classic and 20,000 on Big Board: about 26 million games.
Player level 1 (55 / 235 balls), auto-daub on, abilities used as soon as there is energy,
smart targets for Sleight of Hand, Chain Reaction and level-2 Bombs. Raw numbers: `docs/sim-results-1.0.4.json`.

Numbers below are **extra bingos per game** a talent adds on its own (4 cards unless stated).
Baseline with no talents: 1 card 0.84, 2 cards 1.69, 4 cards 3.36, Big Board 0.35.

## Four corners (new in 1.0.4)

| Mode | Bingos/game before | After |
|---|---|---|
| Classic, 1 card | 0.75 | 0.84 (+11%) |
| Classic, 4 cards | 3.00 | 3.36 (+12%) |
| Big Board | 0.15 | 0.35 (x2.3) |

On the Big Board, four corners is far easier than any 13-square line, so most Big Board bingos now come from corners.

## Bingo talents, level 1 -> 5 (4 cards)

| Talent | L1 | L2 | L3 | L4 | L5 | Big Board L5 |
|---|---|---|---|---|---|---|
| Sleight of Hand (75) | 2.85 | 3.71 | 5.38 | **9.45** | 5.39 | 3.29 (L4: 5.83) |
| Wild Daub (50) | 2.31 | 3.67 | 5.11 | 6.55 | 8.14 | 2.79 |
| Bomb (100) | 0.87 | 1.41 | 2.14 | 4.17 | 6.24 | **5.56** |
| Meteor (passive) | 2.24 | 3.25 | 4.27 | 5.16 | 6.09 | 1.72 |
| Chain Reaction (75) | 1.44 | 2.53 | 3.46 | 4.30 | 5.06 | 2.65 |
| Lightning (100) | 1.40 | 1.95 | 2.52 | 3.19 | 3.90 | 1.11 |
| Line Blast (75) | 0.67 | 0.88 | 1.53 | 1.71 | 2.39 | 0.47 |
| Extra Balls (passive) | 0.29 | 0.60 | 0.95 | 1.29 | 1.68 | 0.07 |
| Redraw (passive) | 0.29 | 0.45 | 0.61 | 0.77 | 0.95 | 0.04 |
| Peek (50) | 0.00 | 0.01 | 0.00 | 0.00 | 0.00 | 0.00 |

All talents maxed, best loadout (e.g. Wild + Lightning + Bomb + Chain): 23.7 bingos/game on 4 cards, 5.9 on 1 card, 7.4 on Big Board.

## Coin talents, extra coins per game at L5

| Talent | 1 card | 4 cards | Big Board |
|---|---|---|---|
| Golden Ball (passive) | 139 | 556 | 171 |
| Midas Touch (50) | 34 | 391 | 2,346 |
| Patience Pays (passive) | 0 | 249 | 2,161 |
| Coin Magnet (75) | 5 | 125 | 80 |
| Lucky Purse (passive) | 8 | 34 | 39 |

For scale, a Classic bingo pays 50 coins, so Wild Daub L5 is worth about 430 coins a game on 4 cards.

## Problems found

1. **Peek does nothing.** Seeing the next balls can't be acted on, so it adds 0 bingos at every level (levels 4-5 only give back a little energy).
2. **Sleight of Hand level 5 is a downgrade.** L5 swaps the 75% energy refund for a second swap: 9.45 -> 5.39 bingos. L4 is also the strongest talent in the game.
3. **Meteor is a passive that rivals the best actives** (6.1 at L5) and stacks on top of any loadout for free.
4. **1-card games can't use big abilities.** A card has 24 numbers, so 55 balls give about 13 hits = 65 energy. Bomb and Lightning are never usable, 75-energy talents fire in only 30% of games, and Patience Pays never triggers.
5. **Bomb's curve is lopsided:** weak at L1-3, then shrapnel at L4-5 triples it (Big Board 0.58 -> 5.56, the best Big Board talent).
6. **Line Blast is the weakest destroyer,** and its "you choose the direction" levels add almost nothing, because you choose before you know which square it will hit.
7. **Coin Magnet and Lucky Purse are weak** next to Golden Ball and Midas Touch.
8. **Extra Balls and Redraw do almost nothing on the Big Board** (+5 balls on 235).

## Suggested changes (not made yet)

1. Peek: rework so it can be acted on, e.g. "See the next N balls and send one you don't want to the bottom of the pile".
2. Sleight of Hand: refunds 20/35/50% at L2-4, and L5 = two swaps plus the 50% refund. Re-simulate to land L5 near Wild Daub L5.
3. Meteor: halve the chances (0.5% -> 1.5%), or shrink the blast from 5x5 to 3x3.
4. Energy per hit by card count: 1 card 10, 2 cards 7, 4 cards 5 (Big Board 5), so every talent can be used in every mode.
5. Bomb: smooth the curve, e.g. L3 all 8 + 1 shrapnel, L4 + 2, L5 + 3.
6. Line Blast: choose the direction when it goes off, and hit 2 squares each way.
7. Coin Magnet: 2 coin squares per draw, or 8 draws. Lucky Purse: +1 coin square per level instead of a chance to double.
8. Big Board: Extra Balls and Redraw at 3x strength there.
9. Big Board corners: keep, or pay a smaller corner bingo (e.g. 500 coins) so lines stay the big prize.

Every suggestion can be re-simulated with `tools/sim.js` before it ships.
