# Carroms

**Play it now: [bharathmuppaneni571.github.io/carroms](https://bharathmuppaneni571.github.io/carroms/)**

A carrom board for two, played in the browser. One player sends a link, the other opens it, and they play live, phone to phone. It is a plain static site, so it runs from GitHub Pages as it is, with no build step, server or account.

## Play

- **By link:** choose "Play a friend by link", send the link, and keep the game open. It starts on both phones when your friend joins. If a phone locks, reloads or loses signal, the game picks up where it was.
- **On one phone:** pass the phone between you, or lay it flat and sit on opposite sides.

Slide the striker along the base line, pull back anywhere on the board, and let go. On a keyboard: left and right arrows move the striker, A and D turn the aim, up and down set the power, Enter strikes.

## Hosting

GitHub Pages serves the `main` branch from the root folder, so every push to `main` updates the live game. The picture shown when a link is shared is set by the `og:image` address in `index.html`.

## How two phones connect

The browsers talk directly over WebRTC. [Trystero](https://github.com/dmotz/trystero) uses public Nostr relays only to introduce them, and the introduction is encrypted with the code in the link. No game data is stored anywhere but the two phones.

Some mobile and office networks refuse direct connections. The game says so when it can tell, and switching one phone between Wi-Fi and mobile data often helps. For a lasting fix, add a TURN relay to `TURN` in `js/config.js`.

The striking phone sends the stroke and its result. The other phone replays the same stroke, so both boards always match.

## Rules

The game follows the Laws of Carrom for singles, as published at [carrom.co.uk](https://www.carrom.co.uk/?p=62), and the comments in `js/rules.js` give the law numbers. That covers the toss, three tries to break, turns, dues placed by the opponent, taking and covering the queen, every way a board can end, scoring to 25, the eight-board limit, best of three, and the optional 15-second limit.

The board is drawn to the measurements in Section I: 74 cm across, 4.45 cm pockets, a 15 g striker and 5.25 g coins. A full stroke makes about three and a half runs of the board, the smoothness the laws ask for.

What a flat screen can't show:

- Coins never jump off the board or stand on edge (65 to 71).
- Rules on hands, elbows, seating, powder and umpires don't apply (33 to 38, 115 to 136).
- The toss winner always breaks, since choosing a side means nothing here (39).
- When a foul gives the opponent an extra point "if demanded", the game always demands it (108 to 112).
- If both players' last coins drop together after the queen is settled, the laws give no score, so the striking player wins by 3 if they covered her and by 1 if not.

## Code

| File | What it does |
| --- | --- |
| `js/board.js` | Measurements, the opening arrangement, where the striker and dues may go |
| `js/physics.js` | Friction, spin and collisions. Uses only arithmetic that every browser computes identically |
| `js/rules.js` | The laws, as a pure state machine |
| `js/draw.js`, `js/wood.js` | The board, its timber and the coins, all drawn in code |
| `js/sound.js`, `sounds/` | The strike, coin, frame and pocket sounds |
| `js/net.js`, `js/config.js` | The phone-to-phone link |
| `js/words.js` | What the players are told |
| `js/main.js` | Touch, turns, screens |

`npm test` checks the laws one by one and plays whole matches. `npm start` serves the game at http://localhost:8080.

Typeface: Anek Latin (Open Font License). Connection library: Trystero (MIT). Licences sit beside the files.
Sounds: cut from recordings by Kenney (CC0); sources in [sounds/README.md](sounds/README.md).
