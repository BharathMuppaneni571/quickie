# Snakes and Ladders

**Play it now: [bharathmuppaneni571.github.io/quickie/snakes](https://bharathmuppaneni571.github.io/quickie/snakes/)**

Vaikuntapali, the old Indian Snakes and Ladders of 132 squares, for two to four, phone to phone, on one shared phone, or against the computer. People and computers can also share a board, up to four in all. One of the games in [Quickie](../README.md).

- 132 painted tiles, each with its own small picture that moves: a lamp flickers, a boat rocks, a wheel turns. All of them are our own drawings.
- Ten cane ladders that start on virtues and end in the worlds above, and nine snakes, black mambas and Indian cobras, that lie on faults.
- A six throws again.
- If you like, a number to enter: pick 1 to 6 and everyone waits beside the board until they throw it.
- Everyone picks their own colour, and no two share one.
- Reaching 132, just below Vaikuntam, needs the exact number, unless you choose otherwise.

## How it works

The board, pieces and floor are built in code with [three.js](https://threejs.org). The painted face is one picture (`img/board/base.webp`); the parts that move are cut from a second one (`sheet.webp`), and `parts.json` says where each sits and how it swings, turns, slides or swells. They are all drawn in one go, so the moving pictures cost the phone very little. Whoever made the link keeps the game: their phone throws the die, checks every move against the rules and tells the others. If someone drops off, the game plays their turns until they come back through the same link.

| File | What it does |
| --- | --- |
| `js/rules.js` | The rules, and checks on what other phones send |
| `js/board.js` | The painted tiles and their moving parts, the ladders, and climbing and sliding |
| `js/snake.js` | The snakes: bodies, skins and movement |
| `js/main.js` | The words and options for this game |
| `../shared/board/party.js` | The lobby, turns, and playing by link |
| `../shared/board/view.js` | Camera, die, moving pieces and taps |
| `../shared/board/die.js` | The die, its tray, and whose colour it has |
| `../shared/board/table.js` | Light, floor, wooden pieces and the frame |
| `../shared/board/sound.js` | Sounds, from [free recordings](../shared/board/sounds/README.md) |

`npm test` at the repository's root runs the tests. After changing any file here or in `shared/board/`, raise the `?r=` number everywhere in `index.html`, so that phones fetch the new one.
