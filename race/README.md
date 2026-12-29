# Hill Race

**Play it now: [bharathmuppaneni571.github.io/quickie/race](https://bharathmuppaneni571.github.io/quickie/race/)**

A race for two to four, phone to phone, on five tracks. One of the games in [Quickie](../README.md).

- Cars and autos: cars have the higher top speed, autos pull away and turn quicker, and a lap takes about the same in either.
- Everyone picks their own colour from six, and no two share one.
- Nitro: the ring round the bolt fills as you drive, quicker while you slide or sit behind someone. One tap burns all of it, and then it fills again.
- Five tracks: Pine Hills, a gravel road up from a lakeside hamlet; High Pass, bare mountains under a monastery; City, a bazaar, a metro line and a flyover; Deep Tunnels, an old mine and the caves behind it; and Coast Road, a fishing village, red cliffs and backwaters.
- Morning, monsoon, evening or snow, over one, three or five laps. The monsoon road has less grip. Snow falls only in the hills and on the pass, and the tunnels have no weather.
- Whoever came last starts in front in the next race.
- Someone who drops off can come back through the same link and carries on from where they were.
- Practise on your own against three computer drivers.

You speed up by yourself. Hold the arrows to steer and use the brake before tight bends. On a keyboard: arrow keys, or A, D and S, with the up arrow or W for the nitro.

## How it works

The place is built in code with [three.js](https://threejs.org). Only the ground's textures and the two sculpted bodies are downloaded (about 800 kB, in `img/look/`). Each phone drives its own vehicle and sends its place about fifteen times a second. Whoever made the link keeps the race: their phone passes the places on, sets the start by one shared clock and settles the result.

The picture steps itself down on phones that can't keep up, by drawing fewer dots, less grass, simpler shadows and lighter plants in the distance.

| File | What it does |
| --- | --- |
| `js/track.js` | The road of each track, and the shape of the land around it |
| `js/drive.js` | How vehicles move, bump, tow and burn nitro, and the computer drivers |
| `js/race.js` | The grid, places and results, and checks on what other phones send |
| `js/world.js`, `js/town.js` | Pine Hills, and the parts that every place on open land shares |
| `js/pass.js`, `js/crag.js`, `js/rock.js` | What High Pass adds: flags, the monastery and its crag, layered rock |
| `js/city.js`, `js/facades.js`, `js/street.js` | City: streets and wet road, buildings, and everything along the kerb |
| `js/coast.js`, `js/palms.js`, `js/sea.js` | Coast Road: the village and cliffs, palms, and the water |
| `js/mine.js`, `js/cave.js` | Deep Tunnels, all of it under the ground, and the rock, crystal, water and baked lamplight it is made of |
| `js/ground.js` | Land, gravel road, and the grass that travels with the camera |
| `js/plants.js` | Pines, trees, bushes and stones, each in three weights |
| `js/sky.js` | Sky and snow peaks |
| `js/vehicles.js` | The car and the auto |
| `js/stage.js` | Camera, springs, dust, tracks, nitro flames, rain, snow and how much detail to draw |
| `js/sound.js` | Engines, tyres and weather, made in code |
| `js/main.js` | Screens, steering, and racing by link |

`npm test` at the repository's root runs the tests. After changing any file here, raise the `?r=` number everywhere in `index.html`, so that phones fetch the new one.

## Libraries

`../shared/vendor/three.js` is three.js 0.188.0 (MIT), cut down to the parts used here with `esbuild --bundle --minify --format=esm`.
