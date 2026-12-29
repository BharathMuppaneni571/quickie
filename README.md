# Quickie

**Play now: [bharathmuppaneni571.github.io/quickie](https://bharathmuppaneni571.github.io/quickie/)**

Quick games to play with friends. One person sends a link, the others open it, and everyone plays live from their own phone. It is a plain static site: no build step, no server and no accounts.

| Game | Players | Folder |
| --- | --- | --- |
| [Carroms](https://bharathmuppaneni571.github.io/quickie/carroms/) | Two or four | [`carroms/`](carroms/README.md) |

## Hosting

GitHub Pages serves the `main` branch from the root folder, so every push to `main` updates the site.

## Layout

- `index.html`, `home/`: the front page that lists the games.
- One folder for each game, with its own page, code, tests and README.
- `shared/`: the typeface and the connection library that the games have in common, with their licences.

`npm test` runs every game's tests. `npm start` serves the site at http://localhost:8080.
