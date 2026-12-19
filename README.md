# Ultimate Bingo

Android bingo game: 5x5 cards (1, 2 or 4 at once) and a 13x13 Big Board, talents and abilities,
36 themed card skins, 100 achievements, daily login coins and an online leaderboard.
The game itself is an HTML/JS app (`app/assets/www`) inside a small native WebView shell.

## Layout

| Path | What it is |
|---|---|
| `app/assets/www/` | The game: `index.html`, `css/`, `js/` (engine, data, app UI, ball cage, audio, online leaderboard), `audio/`, `fonts/` (Fredoka, OFL), `img/` |
| `app/src/com/ultimatebingo/app/` | Native shell: `MainActivity` (WebView), `Bridge` (JS `Native.*` calls), `Updater` (Check for updates) |
| `app/res/`, `app/AndroidManifest.xml` | Icon, name, theme, permissions |
| `version.properties` | Version name/code and the GitHub repo used for updates |
| `tools/build.sh` | Builds and signs the APK (no Gradle needed) |
| `tools/make_config.py` | Writes `js/config.js` from `version.properties` |
| `tools/sim.js` | Balance simulator that plays the real engine (`--matrix` runs every talent x level x mode) |
| `docs/BALANCE.md` | Latest talent balance report |
| `release/` | Latest APK + `update.json` (fallback update source) |

## Building

```
sudo apt install aapt dalvik-exchange zipalign apksigner   # plus JDK 17+ and python3
KEYSTORE=/path/to/ultimate-bingo-release.jks KS_PASS=... tools/build.sh
```

Every release **must** be signed with the same `ultimate-bingo-release.jks` key (alias `ultimatebingo`,
cert SHA-256 `6B:BB:C1:B6:...:D7:DB`), or phones refuse to update over the installed copy.
The key is kept outside this repo.

## Releasing an update

1. Bump `VERSION_NAME` and `VERSION_CODE` in `version.properties`, then build.
2. Copy the APK into `release/`, update `release/update.json` (version, apk URL, sha256, size, notes).
3. Publish a GitHub release tagged `v<version>` with the APK attached.

The app's **Check for updates** reads the latest GitHub release (`/releases/latest`, first `.apk` asset)
and falls back to `release/update.json` on `main`. The repo must stay **public** for this to work.

## Game rules (summary)

- Fully random draws, no tailored odds. Every completed line (rows, columns, diagonals) and the four corners is a win; cards keep playing.
- 5x5 cards use numbers 1-99; Big Board is 13x13 with 168 numbers from 1-350 placed randomly.
- Balls per game: 55 (5x5) / 235 (Big Board); after level 100: 50/220; after level 200: 45/202.
- 3 coin squares per card (6 with Lucky Purse). Level 2 after 3 games, then prime numbers of wins per level.
- Talent cost grows x1.09 per level bought. No real-money purchases.
- Energy is charged only by natural draws (20 hits = full). Abilities: 50% tier Peek, Wild Daub, Midas;
  75% tier Coin Magnet, Sleight of Hand, Line Blast, Chain Reaction; 100% tier Bomb, Lightning.
  Passives: Lucky Purse, Golden Ball, Patience Pays, Extra Balls, Redraw, Meteor. Players pick 4 active abilities per game.

## History

1.0.0 - 1.0.2 were published from an earlier GitHub account. This repo was rebuilt from the 1.0.2 APK
(game files are byte-identical; the Java shell was recovered and tidied). 1.0.3 only moves the
update check to `DragonFireGamesX/ultimate-bingo`.
