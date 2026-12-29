# Daadi

**Play it now: [bharathmuppaneni571.github.io/quickie/daadi](https://bharathmuppaneni571.github.io/quickie/daadi/)**

The old floor and temple-step game, also called Navakankari, Saalu Mane Ata or nine men's morris. For two: phone to phone, on one shared phone, or against an easy or a hard computer. One of the games in [Quickie](../README.md).

- Each player has nine coins. You take turns to put one on a free point.
- Three of your coins in a line make a daadi, and take one of the other player's coins.
- A coin that is in a daadi is safe, unless every coin left is in one. Two daadis closed by one move still take one coin.
- When all the coins are down, you slide one a step along a line each turn. A daadi can be opened and closed again.
- With three coins left you go on sliding or, if you chose so before the game, jump to any free point.
- You win when the other player has two coins left or can't move.
- It's a draw when the same position comes up three times, or after 30 moves each with no coin taken.
- Whoever lost begins the next game.

## How it works

The board, coins and floor are built in code with [three.js](https://threejs.org): there are no models to download. The marble face and the walnut are pictures made for this game. Whoever made the link keeps the game: their phone checks every move against the rules and tells the other. If someone drops off, the game plays their turns until they come back through the same link.

| File | What it does |
| --- | --- |
| `js/rules.js` | The rules, the computer player, and checks on what the other phone sends |
| `js/board.js` | The marble board, the coins, and picking or dragging one |
| `js/main.js` | The words and options for this game |
| `../shared/board/party.js` | The lobby, turns, and playing by link |
| `../shared/board/view.js` | Camera, moving pieces and taps |
| `../shared/board/studio.js` | Lamp, reflections and carved shapes |
| `../shared/board/sound.js` | Sounds, from [free recordings](../shared/board/sounds/README.md) |

`npm test` at the repository's root runs the tests. After changing any file here or in `shared/board/`, raise the `?r=` number everywhere in `index.html`, so that phones fetch the new one.
