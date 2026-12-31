# Golden Hour Football

A retro 11 v 11 football game for the browser, in the spirit of early 2000s console football. The players, badges, artwork and sounds are original. Real Madrid and Barcelona appear by name and kit colours only, with invented players, badges and sponsors; the other eight clubs are invented. This is a fan project with no connection to any club or game publisher.

![v23 kits](screenshots/v23-kits.jpg)

## Play

Download the repository and open `index.html` in a browser. There is nothing to install or build. Online matches and the leaderboard need the hosted version of the game on claude.ai.

| Key | With the ball | Defending |
| --- | --- | --- |
| Arrows | move | move |
| S | short pass | close down |
| A | long pass, cross | slide tackle |
| Q | through ball | change player |
| D | shoot (hold for power) | team-mate presses |
| W | through ball | goalkeeper out |
| E | close control | |
| Space | sprint | sprint |
| Esc | pause | pause |
| R | record video on or off | record video on or off |

On a phone or tablet, on-screen controls appear: a stick under the left thumb (push it far out to sprint) and buttons on the right.

## Versions

Each version is one commit, titled `v1`, `v2` and so on. [VERSIONS.md](VERSIONS.md) records what changed in each one and what is still missing. It mentions some notes and test scripts that are not in this repository.

## Code

- `js/physics.js`: ball and player movement numbers
- `js/sim.js`: the match itself, with no drawing code
- `js/body.js`, `js/render.js`: players, stadium and camera
- `js/main.js`: screens, keyboard and game loop
- `js/touch.js`: on-screen controls for phones
- `js/own.js`: a player's own crest and shirt pictures, kept in their browser
- `js/net.js`, `js/online.js`, `js/scores.js`: online matches and leaderboard
- `js/film.js`: records a match and makes videos from it
- `js/three.min.js`, `js/lib/`: third-party code, see [licenses](licenses/README.md)
