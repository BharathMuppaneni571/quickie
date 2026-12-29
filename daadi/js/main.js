import { play } from '../../shared/board/party.js';
import * as rules from './rules.js';
import { board } from './board.js';

const { inHand, left, jumps } = rules;
const coins = (n) => (n === 1 ? '1 coin' : `${n} coins`);

play({
  key: 'daadi', folder: 'daadi', app: 'breysonlabs-daadi-1', title: 'Daadi', invite: 'Come and play Daadi with me.', loading: 'Setting out the board',
  rules, board, opts: { three: 'step', level: 'easy' }, pair: true, likes: [0, 3, 1, 2],
  optsWords: (o) => (o.three === 'jump' ? 'With three coins left, you may jump anywhere.' : 'Coins always slide one step.'),
  corner: (seat, me) => (seat === me ? 3 : 0),
  chip: (g, s) => (inHand(g, s) ? `${inHand(g, s)} to place` : `${coins(left(g, s))} left`),
  say: {
    move: (g, name) => { const your = name ? `${name}'s` : 'Your', t = g.todo; return t === 'take' ? (name ? `Daadi for ${name}!` : 'Daadi!') : t === 'place' ? (name ? `${name}: place a coin` : 'Place a coin') : `${your} turn`; },
    wait: (g, name) => (g.todo === 'take' ? `Daadi for ${name}!` : `${name}'s turn`),
    moved: (ev, called, g, me) => {
      const other = g.seats.find((s) => s !== g.turn), his = other === undefined ? '' : called(other) === 'You' ? 'your' : `${called(other)}'s`;
      if (ev?.k === 'gone') return 'Someone has left the game.'; if (g.phase === 'over') return '';
      if (g.todo === 'take') return `Three in a line. ${me ? 'Tap a ringed coin' : `${called(g.turn)} takes one of ${his} coins`}${me ? ' to take it.' : '.'}`;
      if (ev?.k === 'take' && !(me && called(ev.seat) === 'You')) return `${called(ev.seat)} took ${called(g.turn) === 'You' ? 'one of your coins' : `one of ${called(g.turn)}'s coins`}.`;
      if (g.todo === 'slide' && g.quiet >= 40) return `A draw in ${rules.QUIET - g.quiet} moves unless a coin is taken.`;
      if (!me) return ''; return g.todo === 'place' ? 'Tap a point. Three in a line is a daadi.' : jumps(g, g.turn) ? 'Tap a coin, then any free point.' : 'Tap a coin, then where it should go.';
    },
  },
  scores: (g, s) => `${coins(g.at[s] ? left(g, s) : 0)} left`,
  /** Why the game ended. */
  why: (g, called) => {
    const [w, l] = [g.result[0], g.result[1]], name = (s) => (called(s) === 'You' ? 'you' : called(s));
    if (g.draw === 'again') return 'The same position came up three times.'; if (g.draw === 'quiet') return `${rules.QUIET / 2} moves each, and nobody took a coin.`; if (l === undefined) return 'The other player has left.';
    return g.stuck ? `${called(l)} had no move left.` : `${called(l) === 'You' ? 'You have' : `${name(l)} has`} only two coins left.`.replace(/^./, (c) => c.toUpperCase());
  },
});
