import { play } from '../../shared/board/party.js';
import * as rules from './rules.js';
import { board } from './board.js';

const { inHand, shut, choices, moveOf, overOf } = rules;
const isTiger = (g, s) => s === g.tiger, side = (g, s) => (isTiger(g, s) ? 'Tigers' : 'Goats'), goats = (n) => (n === 1 ? '1 goat' : `${n} goats`), left = (g) => rules.GOATS - g.eaten.length;
const other = (o) => (o.side === 'goats' ? 'tigers' : 'goats'), cap = (w) => w[0].toUpperCase() + w.slice(1);

play({
  key: 'puli', folder: 'puli', app: 'breysonlabs-puli-1', title: 'Puli Meka', invite: 'Come and play Puli Meka with me.', loading: 'Letting the goats out',
  rules, board, opts: { side: 'goats', need: '5', level: 'easy' }, pair: true, likes: [3, 0, 1, 2],
  optsWords: (o) => `${cap(o.side)} for whoever made the link. Tigers win by eating ${Number(o.need) === rules.GOATS ? 'all the' : o.need} goats.`,
  sides: (o) => [cap(o.side), cap(other(o))],
  /** Sides swap after every game. */
  again: (o) => ({ ...o, side: other(o) }),
  corner: (seat, me) => (seat === me ? 3 : 0),
  chip: (g, s, same) => { const t = isTiger(g, s) ? `${same ? 'Ate' : 'ate'} ${g.eaten.length} of ${g.need}` : inHand(g) ? `${inHand(g)} to place` : `${left(g)} left`; return same ? t : `${side(g, s)}, ${t}`; },
  say: {
    move: (g, name) => (name ? `${name}' turn` : { place: 'Place a goat', move: 'Move a goat', hunt: 'Move a tiger' }[g.todo]),
    wait: (g, name) => `${name}'s turn`,
    moved: (ev, called, g, me) => {
      if (ev?.k === 'gone') return 'Someone has left the game.'; if (g.phase === 'over') return '';
      if (ev?.k === 'eat') return `The tigers have eaten ${goats(g.eaten.length)}.${me && g.todo === 'place' ? ' Tap a point to place yours.' : ''}`;
      if (g.quiet >= 40) return `A draw in ${rules.QUIET - g.quiet} moves unless a goat is eaten.`;
      const n = shut(g).length; if (n && g.todo !== 'hunt' && !(g.todo === 'place' && me && g.seq < 6)) return n === 1 ? 'One tiger is shut in.' : `${n} tigers are shut in.`;
      if (!me) return ''; if (g.todo === 'place') return 'Tap a point to put a goat there.'; if (g.todo === 'move') return 'Tap a goat, then the point next to it.';
      return choices(g).some((c) => overOf(...moveOf(c)) !== null) ? 'A goat is in reach. Leap over it to eat it.' : 'Tap a tiger, then where it should go.';
    },
  },
  scores: (g, s) => (isTiger(g, s) ? `Ate ${goats(g.eaten.length)}` : `${goats(left(g))} left`),
  /** Why the game ended. */
  why: (g) => {
    if (g.draw === 'again') return 'The same position came up three times.'; if (g.draw === 'quiet') return `${rules.QUIET / 2} moves each, and no goat was eaten.`; if (g.result.length < 2) return 'The other player has left.';
    return isTiger(g, g.result[0]) ? `The tigers ate ${goats(g.eaten.length)}.` : 'All three tigers are shut in.';
  },
});
