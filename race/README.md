# Hill Race

**Play it now: [bharathmuppaneni571.github.io/quickie/race](https://bharathmuppaneni571.github.io/quickie/race/)**

A race for two to four, phone to phone, on a hill road that climbs from a lakeside town through tea gardens and back. One of the games in [Quickie](../README.md).

- Cars and autos: cars have the higher top speed, autos pull away and turn quicker, and a lap takes about the same in either.
- Morning, monsoon or evening light, over one, three or five laps. The monsoon road has less grip.
- Whoever came last starts in front in the next race.
- Someone who drops off can come back through the same link and carries on from where they were.
- Practise on your own against three computer drivers.

You speed up by yourself. Hold the arrows to steer and use the brake before tight bends. On a keyboard: arrow keys, or A, D and S.

## How it works

Everything on the road is built in code with [three.js](https://threejs.org): there are no models or textures to download. Each phone drives its own vehicle and sends its place about fifteen times a second. Whoever made the link keeps the race: their phone passes the places on, sets the start by one shared clock and settles the result.

The picture steps itself down on phones that can't keep up, by drawing fewer dots, simpler shadows and lighter plants in the distance.

| File | What it does |
| --- | --- |
| `js/track.js` | The road, and the hills around it |
| `js/drive.js` | How vehicles move, bump and tow, and the computer drivers |
| `js/race.js` | The grid, places and results, and checks on what other phones send |
| `js/world.js`, `js/town.js`, `js/plants.js` | The place, in its three lights |
| `js/vehicles.js` | The car and the auto |
| `js/stage.js` | Camera, dust, rain and how much detail to draw |
| `js/sound.js` | Engines, tyres and weather, made in code |
| `js/main.js` | Screens, steering, and racing by link |

`npm test` at the repository's root runs the tests. After changing any file here, raise the `?r=` number everywhere in `index.html`, so that phones fetch the new one.

## Libraries

`../shared/vendor/three.js` is three.js 0.188.0 (MIT), cut down to the parts used here with `esbuild --bundle --minify --format=esm`.
