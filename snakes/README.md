# Snakes and Ladders

**Play it now: [bharathmuppaneni571.github.io/quickie/snakes](https://bharathmuppaneni571.github.io/quickie/snakes/)**

Snakes and Ladders for two to four, phone to phone, on one shared phone, or against the computer. People and computers can also share a board, up to four in all. One of the games in [Quickie](../README.md).

- Eight bamboo ladders and eight snakes, each drawn from a real Indian species: spectacled cobra, common krait, banded krait, Russell's viper, rock python, green vine snake, checkered keelback and ornate flying snake. They breathe, look about and taste the air.
- A six throws again.
- Reaching 100 needs the exact number, unless you choose otherwise.

## How it works

The board, pieces and floor are built in code with [three.js](https://threejs.org): there are no models or textures to download. Whoever made the link keeps the game: their phone throws the die, checks every move against the rules and tells the others. If someone drops off, the game plays their turns until they come back through the same link.

| File | What it does |
| --- | --- |
| `js/rules.js` | The rules, and checks on what other phones send |
| `js/board.js` | The painted squares, the ladders, and climbing and sliding |
| `js/snake.js` | The snakes: bodies, skins and movement |
| `js/main.js` | The words and options for this game |
| `../shared/board/party.js` | The lobby, turns, and playing by link |
| `../shared/board/view.js` | Camera, die, moving pieces and taps |
| `../shared/board/die.js` | The die, its tray, and whose colour it has |
| `../shared/board/table.js` | Light, floor, wooden pieces and the frame |
| `../shared/board/sound.js` | Sounds, from [free recordings](../shared/board/sounds/README.md) |

`npm test` at the repository's root runs the tests. After changing any file here or in `shared/board/`, raise the `?r=` number everywhere in `index.html`, so that phones fetch the new one.
