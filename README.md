# Quickie

**Play now: [bharathmuppaneni571.github.io/quickie](https://bharathmuppaneni571.github.io/quickie/)**

Quick games to play with friends. One person sends a link, the others open it, and everyone plays live from their own phone. It is a plain static site: no build step, no server and no accounts.

| Game | Players | Folder |
| --- | --- | --- |
| [Carroms](https://bharathmuppaneni571.github.io/quickie/carroms/) | Two or four | [`carroms/`](carroms/README.md) |
| [Hill Race](https://bharathmuppaneni571.github.io/quickie/race/) | Two to four, or practise alone | [`race/`](race/README.md) |
| [Ludo](https://bharathmuppaneni571.github.io/quickie/ludo/) | Two to four, by link, on one phone or against the computer | [`ludo/`](ludo/README.md) |
| [Snakes and Ladders](https://bharathmuppaneni571.github.io/quickie/snakes/) | Two to four, by link, on one phone or against the computer | [`snakes/`](snakes/README.md) |

## Hosting

GitHub Pages serves the `main` branch from the root folder, so every push to `main` updates the site.

## Layout

- `index.html`, `home/`: the front page that lists the games.
- One folder for each game, with its own page, code, tests and README.
- `shared/`: what the games have in common. `link.js` connects the phones, `config.js` holds its settings, `colours.js` lets everyone choose a colour, `fonts/` the typeface and `vendor/` the two libraries, with their licences. `board/` is everything the board games share: the table and pieces in 3D, the die, turns, the lobby and sounds.

`npm test` runs every game's tests. `npm start` serves the site at http://localhost:8080.
