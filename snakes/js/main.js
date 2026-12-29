import { play } from '../../shared/board/party.js';
import * as rules from './rules.js';
import { board } from './board.js';

play({
  key: 'snakes', app: 'breysonlabs-snakes-1', title: 'Snakes and Ladders', invite: 'Come and play Snakes and Ladders with me.', loading: 'Waking the snakes',
  rules, board, opts: { finish: 'exact' }, handOver: true,
  optsWords: (o) => (o.finish === 'exact' ? 'You need the exact number to reach 100.' : 'Any number that reaches 100 will do.'),
  chip: (g, s) => (g.at[s] ? `On ${g.at[s]}` : 'Start'),
  say: {
    move: () => '',
    rolled: ({ from, foot, to, die }, who) => (foot === from ? `${who} threw a ${die} and ${who === 'You' ? 'need' : 'needs'} a ${100 - from}.` : to > foot ? `${who} climbed from ${foot} to ${to}.` : to < foot ? `${who} slid from ${foot} down to ${to}.` : `${who} threw a ${die}.`),
    moved: () => 'Someone has left the game.',
  },
  scores: (g, s) => `On ${g.at[s]}`,
});
