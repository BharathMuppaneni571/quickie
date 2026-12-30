# Quickie

**Play now: [breysonlabs.in/quickie](https://breysonlabs.in/quickie/)**

Quick games to play with friends. One person sends a link, the others open it, and everyone plays live from their own phone. It is a plain static site with no build step and no accounts. A tiny server of our own brings the phones together.

| Game | Players | Folder |
| --- | --- | --- |
| [Carroms](https://breysonlabs.in/quickie/carroms/) | Two or four | [`carroms/`](carroms/README.md) |
| [Hill Race](https://breysonlabs.in/quickie/race/) | Two to four, or practise alone | [`race/`](race/README.md) |
| [Ludo](https://breysonlabs.in/quickie/ludo/) | Two to four, by link, on one phone or against the computer | [`ludo/`](ludo/README.md) |
| [Snakes and Ladders](https://breysonlabs.in/quickie/snakes/) | Two to four, by link, on one phone or against the computer | [`snakes/`](snakes/README.md) |
| [Daadi](https://breysonlabs.in/quickie/daadi/) | Two, by link, on one phone or against the computer | [`daadi/`](daadi/README.md) |
| [Puli Meka](https://breysonlabs.in/quickie/puli/) | Two, by link, on one phone or against the computer | [`puli/`](puli/README.md) |

## Playing with the same friends again

The clock button beside "Play friends by link" lists everyone you've played with by link, last first, in any of the games. One tap opens your table with them. They join by tapping your name in the same game, or through the link. Nothing alerts their phone, so they have to open the game.

## Hosting

GitHub Pages serves the `main` branch from the root folder, so every push to `main` updates the site.

Cloudflare serves the same files at `breysonlabs.in/quickie` and runs the meeting server there. `wrangler.json` sets both up, and `.assetsignore` lists what stays out of the site. Once the repo is connected in Cloudflare (Workers & Pages), every push to `main` updates it there too. `npx wrangler dev` previews it at http://localhost:8787/quickie/ (Wrangler 4.148 or later).

## How the phones connect

`server/meet.js` is a small Cloudflare Worker at `breysonlabs.in/quickie/meet`, with one room (a Durable Object) for each link. Phones with the same link meet there, and the game starts at once. The two phones then open a direct line and play over that. Where a network refuses direct lines, the moves keep going through the room, so everyone can play. The room only passes notes on: it stores nothing, never sees the code in the link and sleeps while nobody is moving. Only pages on breysonlabs.in and this repo's GitHub Pages can use it.

It runs on Cloudflare's free plan, which allows 100,000 requests a day. A phone uses a few of them for a whole game.

## Layout

- `index.html`, `home/`: the front page that lists the games.
- One folder for each game, with its own page, code, tests and README.
- `server/`: the meeting server.
- `shared/`: what the games have in common. `link.js` connects the phones, `config.js` holds its settings, `colours.js` lets everyone choose a colour, `friends.js` keeps the list of people you've played with (on your phone only, shared by all the games), `fonts/` the typeface and `vendor/` the 3D library, with their licences. `board/` is everything the board games share: the table and pieces in 3D, the die, turns, the lobby and sounds.

`npm test` runs every game's tests. `npm start` serves the site at http://localhost:8080.
