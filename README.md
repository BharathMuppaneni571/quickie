# Quickie

**Play now: [bharathmuppaneni571.github.io/quickie](https://bharathmuppaneni571.github.io/quickie/)**

Quick games to play with friends. One person sends a link, the others open it, and everyone plays live from their own phone. It is a plain static site: no build step, no server and no accounts.

| Game | Players | Folder |
| --- | --- | --- |
| [Carroms](https://bharathmuppaneni571.github.io/quickie/carroms/) | Two or four | [`carroms/`](carroms/README.md) |
| [Hill Race](https://bharathmuppaneni571.github.io/quickie/race/) | Two to four, or practise alone | [`race/`](race/README.md) |
| [Ludo](https://bharathmuppaneni571.github.io/quickie/ludo/) | Two to four, by link, on one phone or against the computer | [`ludo/`](ludo/README.md) |
| [Snakes and Ladders](https://bharathmuppaneni571.github.io/quickie/snakes/) | Two to four, by link, on one phone or against the computer | [`snakes/`](snakes/README.md) |
| [Daadi](https://bharathmuppaneni571.github.io/quickie/daadi/) | Two, by link, on one phone or against the computer | [`daadi/`](daadi/README.md) |
| [Puli Meka](https://bharathmuppaneni571.github.io/quickie/puli/) | Two, by link, on one phone or against the computer | [`puli/`](puli/README.md) |

## Playing with the same friends again

The clock button beside "Play friends by link" lists everyone you've played with by link, last first, in any of the games. One tap opens your table with them. They join by tapping your name in the same game, or through the link. Nothing can alert their phone: there is no server.

## Hosting

GitHub Pages serves the `main` branch from the root folder, so every push to `main` updates the site.

The same files can also be served by Cloudflare at `breysonlabs.in/quickie`. `wrangler.json` holds that address, and `.assetsignore` lists what stays out of the site. Once the repo is connected in Cloudflare (Workers & Pages), every push to `main` updates it there too. `npx wrangler dev` previews it at http://localhost:8787/quickie/ (Wrangler 4.148 or later).

## Layout

- `index.html`, `home/`: the front page that lists the games.
- One folder for each game, with its own page, code, tests and README.
- `shared/`: what the games have in common. `link.js` connects the phones, `config.js` holds its settings, `colours.js` lets everyone choose a colour, `friends.js` keeps the list of people you've played with (on your phone only, shared by all the games), `fonts/` the typeface and `vendor/` the two libraries, with their licences. `board/` is everything the board games share: the table and pieces in 3D, the die, turns, the lobby and sounds.

`npm test` runs every game's tests. `npm start` serves the site at http://localhost:8080.
