import { play } from '../../shared/board/party.js';
import * as rules from './rules.js';
import { board } from './board.js';

const { LAST, waiting } = rules;
/** What stands on the squares where a ladder or a snake begins, as painted on the board. */
const VIRTUES = { 16: 'Virtue', 19: 'Good conduct', 30: 'Faith', 41: 'Offering', 52: 'Wisdom', 63: 'Devotion', 65: 'A pure heart', 74: 'Giving', 79: 'Dharma', 87: 'Kindness' };
const FAULTS = { 26: 'hatred', 47: 'greed', 55: 'Duryodhana', 61: 'anger', 75: 'Karkotaka', 106: 'Arukasura', 110: 'envy', 117: 'delusion', 121: 'pride' };

play({
  key: 'vaikuntapali', folder: 'snakes', app: 'breysonlabs-snakes-2', title: 'Snakes and Ladders', invite: 'Come and play Snakes and Ladders with me.', loading: 'Waking the snakes',
  rules, board, opts: { enter: '0', finish: 'exact' }, handOver: true,
  optsWords: (o) => `${Number(o.enter ?? 0) ? `Throw a ${o.enter} to enter the board. ` : ''}${o.finish === 'exact' ? `You need the exact number to reach ${LAST}.` : `Any number that reaches ${LAST} will do.`}`,
  chip: (g, s) => (g.at[s] ? `On ${g.at[s]}` : waiting(g, s) ? `Needs a ${g.enter}` : 'Start'),
  say: {
    move: () => '',
    turn: (g, again) => (waiting(g, g.turn) ? `${again} Throw a ${g.enter} to enter` : null),
    rolled: ({ from, foot, to, die }, who, g) => (from === 0 && foot === 0 ? `${who} threw a ${die} and ${who === 'You' ? 'need' : 'needs'} a ${g.enter}.` : g.enter && from === 0 ? `${who} threw a ${die} and entered.` : foot === from ? `${who} threw a ${die} and ${who === 'You' ? 'need' : 'needs'} a ${LAST - from}.` : to > foot ? `${VIRTUES[foot]} lifted ${who === 'You' ? 'you' : who} from ${foot} to ${to}.` : to < foot ? `${who} met ${FAULTS[foot]} on ${foot} and slid to ${to}.` : `${who} threw a ${die}.`),
    moved: () => 'Someone has left the game.',
  },
  scores: (g, s) => (g.at[s] ? `On ${g.at[s]}` : 'Never entered'),
});
