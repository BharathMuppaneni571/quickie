# Ludo

**Play it now: [bharathmuppaneni571.github.io/quickie/ludo](https://bharathmuppaneni571.github.io/quickie/ludo/)**

Ludo for two to four, phone to phone, on one shared phone, or against the computer. People and computers can also share a board, up to four in all. One of the games in [Quickie](../README.md).

- A six brings a piece out, and throws again. A third six in a row ends the turn.
- Landing on a single piece of another colour sends it back and earns another throw.
- Starts and flower squares are safe, and so are two pieces of one colour together.
- A shield stands over every safe square with a piece on it, and a piece that is sent back walks home the way it came.
- Home needs the exact number. The first to bring every piece home wins, and the others play on for places.
- The quick game has two pieces each, with one already out.
- Everyone picks their own colour, and no two share one.

## How it works

The board, pieces and floor are built in code with [three.js](https://threejs.org): there are no models or textures to download. Whoever made the link keeps the game: their phone throws the die, checks every move against the rules and tells the others. If someone drops off, the game plays their turns until they come back through the same link.

| File | What it does |
| --- | --- |
| `js/rules.js` | The rules, the computer player, and checks on what other phones send |
| `js/board.js` | The painted board and where each piece stands |
| `js/main.js` | The words and options for this game |
| `../shared/board/party.js` | The lobby, turns, and playing by link |
| `../shared/board/view.js` | Camera, die, moving pieces and taps |
| `../shared/board/die.js` | The die, its tray, and whose colour it has |
| `../shared/board/table.js` | Light, floor, wooden pieces and the frame |
| `../shared/board/sound.js` | Sounds, from [free recordings](../shared/board/sounds/README.md) |

`npm test` at the repository's root runs the tests. After changing any file here or in `shared/board/`, raise the `?r=` number everywhere in `index.html`, so that phones fetch the new one.
