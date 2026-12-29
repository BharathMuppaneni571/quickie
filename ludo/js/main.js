import { play } from '../../shared/board/party.js';
import * as rules from './rules.js';
import { board } from './board.js';

const { CORNER, HOME } = rules;
const homeCount = (g, s) => g.at[s].filter((v) => v === HOME).length;

play({
  key: 'ludo', folder: 'ludo', app: 'breysonlabs-ludo-1', title: 'Ludo', invite: 'Come and play Ludo with me.', loading: 'Setting out the board',
  rules, board, opts: { pieces: 'full' }, handOver: true,
  optsWords: (o) => (o.pieces === 'full' ? 'Full game, four pieces each.' : 'Quick game, two pieces each.'),
  /** Each name stands by its own yard: 0 far left, 1 far right, 2 near right, 3 near left. */
  corner: (seat, me) => (CORNER[seat] - CORNER[me] + 3 + 4) % 4,
  chip: (g, s) => { const place = g.done.indexOf(s), home = homeCount(g, s), out = g.at[s].filter((v) => v >= 0 && v < HOME).length; return place >= 0 ? ['Home 1st', 'Home 2nd', 'Home 3rd'][place] : home ? `${home} of ${g.at[s].length} home` : out ? `${out} out` : 'None out'; },
  say: {
    move: (g, name) => { const yard = rules.choices(g).some((i) => g.at[g.turn][i] < 0), out = rules.choices(g).some((i) => g.at[g.turn][i] >= 0), who = name ? `${name}: ` : ''; return yard && out ? `${who}${name ? 'bring one out or move six' : 'Bring one out or move six'}` : yard ? `${who}${name ? 'bring one out' : 'Bring one out'}` : `${who}${name ? 'pick' : 'Pick'} a piece to move ${g.die}`; },
    rolled: (ev, who) => (ev.lost === 'sixes' ? `Three sixes in a row, so ${who === 'You' ? 'your' : `${who}'s`} turn is over.` : ev.lost === 'stuck' ? `${who} threw a ${ev.die}, with nothing to move.` : ''),
    moved: (ev, called) => (ev.k === 'gone' ? 'Someone has left the game.' : ev.k !== 'move' ? '' : ev.out.length ? `${called(ev.seat)} sent ${called(ev.out[0][0]) === 'You' ? 'your piece' : `${called(ev.out[0][0])}'s piece`} back.` : ev.to === HOME ? `${called(ev.seat)} brought one home.` : ''),
  },
  scores: (g, s) => `${homeCount(g, s)} of ${g.at[s].length} home`,
});
