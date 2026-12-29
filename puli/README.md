# Puli Meka

**Play it now: [bharathmuppaneni571.github.io/quickie/puli](https://bharathmuppaneni571.github.io/quickie/puli/)**

Tigers and goats, the old game also called Aadu Puli Aattam or Puli Joodam. For two: phone to phone, on one shared phone, or against an easy or a hard computer, on either side. One of the games in [Quickie](../README.md).

- One player has three tigers, the other fifteen goats, on a board of 23 points. The tigers start at the top.
- Goats go first and come out one a turn. None may move until all fifteen are out; then one goes a step along a path each turn.
- A tiger goes a step along a path, or leaps straight over a goat to the free point behind it and eats it. One goat a turn, never over a tiger.
- Goats win when no tiger can move.
- Tigers win when they have eaten five goats, or seven, ten or all fifteen if you chose so before the game.
- It's a draw when the same position comes up three times once all the goats are out, or after 30 moves each with no goat eaten.
- The players swap sides after every game.

## How it works

Everything on the board is built in code with [three.js](https://threejs.org): there are no models to download. The animals are carved from smooth shapes and painted point by point when the game loads. The grass is a picture made for this game. Whoever made the link keeps the game: their phone checks every move against the rules and tells the other. If someone drops off, the game plays their turns until they come back through the same link.

| File | What it does |
| --- | --- |
| `js/rules.js` | The rules, the computer player, and checks on what the other phone sends |
| `js/animals.js` | Carves and paints the tiger and the goats |
| `js/board.js` | The clearing, the pens, how the animals move, and picking or dragging one |
| `js/main.js` | The words and options for this game |
| `../shared/board/party.js` | The lobby, turns, and playing by link |
| `../shared/board/view.js` | Camera, moving pieces and taps |
| `../shared/board/studio.js` | Lamp, reflections and carved shapes |
| `../shared/board/sound.js` | Sounds, from [free recordings](../shared/board/sounds/README.md) |

The table's wood comes from `../daadi/img/look/`. `npm test` at the repository's root runs the tests. After changing any file here or in `shared/board/`, raise the `?r=` number everywhere in `index.html`, so that phones fetch the new one.
