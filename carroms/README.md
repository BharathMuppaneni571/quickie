# Carroms

**Play it now: [bharathmuppaneni571.github.io/quickie/carroms](https://bharathmuppaneni571.github.io/quickie/carroms/)**

One of the games in [Quickie](../README.md).

Carrom for two or four, played in the browser. One player sends a link, the others open it, and they play live, phone to phone. It is a plain static site, so it runs from GitHub Pages as it is, with no build step, server or account.

## Play

- **By link:** choose "Play friends by link", send the link, and keep the game open. A game for two starts as soon as your friend joins. For four, the same link works for everyone, and whoever made it presses Start (three is enough to begin). If a phone locks, reloads or loses signal, the game picks up where it was.
- **On one phone:** pass the phone round and the board turns to each player. Two can also lay it flat and sit on opposite sides.
- **Colours:** everyone picks their own from six, for their name and the ring on their striker. The rules still decide who plays white and black.

| Game | Two players | Four players |
| --- | --- | --- |
| **Classic** | The Laws of Carrom, first to 25 | Two pairs, partners opposite |
| **Points** | Any coin counts: black 10, white 20, the queen 50 | The same, everyone for themselves |
| **Race** | No queen, first to clear nine coins | Two pairs |
| **Business** | Buy the holes, arrows and circles, richest after 8, 12 or 20 rounds | The same, everyone for themselves |

Slide the striker along the base line, pull back anywhere on the board, and let go. On a keyboard: left and right arrows move the striker, A and D turn the aim, up and down set the power, Enter strikes.

## How two phones connect

The browsers talk directly over WebRTC. [Trystero](https://github.com/dmotz/trystero) uses public Nostr relays only to introduce them, and the introduction is encrypted with the code in the link. No game data is stored anywhere but the two phones.

Some mobile and office networks refuse direct connections. The game says so when it can tell, and switching one phone between Wi-Fi and mobile data often helps. For a lasting fix, add a TURN relay to `TURN` in `../shared/config.js`.

The striking phone sends the stroke and its result. The other phones replay the same stroke, so every board always matches.

With four, everyone connects to the phone that made the link, which passes each move on. So that phone has to stay in the game: if it drops, the others wait for it. If anyone else drops, it can play on without them, and they get their seat back when they return.

## Rules

Classic follows the Laws of Carrom, as published at [carrom.co.uk](https://www.carrom.co.uk/?p=62), and the comments in `js/rules.js` give the law numbers. That covers the toss, three tries to break, turns, dues placed by the opponent, taking and covering the queen, every way a board can end, scoring to 25, the eight-board limit, best of three, and the optional 15-second limit.

In doubles, the turn passes to the player on the right, partners share a colour, a score and the right to the queen, and the player on the right puts back what a foul costs.

Points, Race and Business have no official laws, so these are house rules, kept close to how they are usually played:

- **Points:** the queen needs a cover, but any coin will do, and none at all if she is the last coin left. Pocketing the striker, or running out of time, costs 10 points, never below zero, and whatever went in with the striker comes back to the middle. The board ends when it is empty.
- **Race:** the classic rules without the queen. Pocketing the other side's last coin gives them the board.
- **Business:** play money only. Everyone starts with $1,000 and there are 17 places: a hole, an arrow and two circles in each of four sectors, and the centre circle.
  - Before each strike you may make one deal: buy a free place, upgrade your own (three levels), or take over a rival's for twice its worth.
  - Pocketed coins pay you: black $50, white $100, the queen $300, more in your own hole. In a rival's hole the money is theirs. A coin that your strike leaves on a rival's place is theirs too.
  - Places pay their owner every turn, half as much again for a whole sector, and the market moves the amount a little each round.
  - Pocketing the striker costs $100, unless it goes off a coin into a rival's hole: that takes $150 from them, and the third time buys them out.
  - You win by owning every place, by buying everyone else out, or with the highest net worth after the last round.
- **When someone leaves a game for four:** in pairs their partner plays for both; in Points and Business their turn is passed over.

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
| `js/rules.js` | The rules of every game, as a pure state machine |
| `js/draw.js`, `js/wood.js` | The board, its timber and the coins, all drawn in code |
| `js/sound.js`, `sounds/` | The strike, coin, frame and pocket sounds |
| `js/net.js` | Checks on what arrives over the phone-to-phone link in `../shared/link.js` |
| `js/business.js` | Places, prices and money in the Business game |
| `js/office.js` | The Business panels, and its marks on the board |
| `js/words.js` | What the players are told |
| `js/main.js` | Touch, turns, screens |

`npm test` checks the laws one by one and plays whole matches of every kind. Run both from the repository's root; `npm start` serves the game at http://localhost:8080/carroms/.

Typeface: Anek Latin (Open Font License). Connection library: Trystero (MIT). Both sit in `../shared` with their licences.
Sounds: cut from recordings by Kenney (CC0); sources in [sounds/README.md](sounds/README.md).
