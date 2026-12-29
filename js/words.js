// Every sentence the players read about the state of play. Each one is written for the
// person reading it: `seat` is the reader.

import { colourOf } from './rules.js';

const men = (n) => (n === 1 ? 'one man' : `${n} men`);
const colour = (st, seat) => (colourOf(st, seat) === 'w' ? 'white' : 'black');

function event(st, e, me, them, seat) {
  const mine = e.by === seat;
  switch (e.t) {
    case 'break':
      if (st.boardNo === 1 && st.gameNo === 1) return mine ? 'You won the toss, so you break with white.' : `${them} won the toss and breaks. You play black.`;
      return mine ? 'You break with white.' : `${them} breaks. You play black.`;
    case 'breakAgain': return mine ? `You missed the men. ${e.left === 1 ? 'One try' : 'Two tries'} left.` : `${them} missed the men and tries again.`;
    case 'breakPassed': return mine ? `No men touched, so the break passes to ${them}.` : `${them} couldn't break, so now you do, still with ${colour(st, seat)}.`;
    case 'own': return mine ? `${e.n === 1 ? 'Pocketed' : `Pocketed ${e.n}`}. Strike again.` : `${them} pocketed ${men(e.n)} and strikes again.`;
    case 'theirs': return mine ? `That was ${them}'s ${e.n === 1 ? 'man' : 'men'}.` : `${them} pocketed ${e.n === 1 ? 'one of your men' : `${e.n} of your men`}.`;
    case 'queenDown': return mine ? 'The queen is down. Cover her with one of your men.' : `${them} has the queen and must cover her now.`;
    case 'queenCovered': return mine ? 'Queen covered. Strike again.' : `${them} covered the queen and strikes again.`;
    case 'queenBack': return 'The queen wasn\'t covered, so she\'s back in the centre.';
    case 'queenEarly': return mine ? 'The queen goes back: pocket one of your own men first.' : `${them} took the queen too early, so she goes back.`;
    case 'queenOwes': return mine ? 'You still owe a man, so the queen goes back.' : `${them} still owes a man, so the queen goes back.`;
    case 'queenStriker': return 'The striker went in with the queen, so she goes back.';
    case 'coverAgain': return mine ? 'You still have to cover the queen.' : `${them} still has to cover the queen.`;
    case 'striker': return mine ? 'You pocketed the striker, which costs a man.' : `${them} pocketed the striker, which costs a man.`;
    case 'placed': return '';
    case 'forgone': return mine ? `You let ${them} off.` : `${them} let you off.`;
    case 'timeout': return mine ? 'Time ran out, which costs a man.' : `${them} ran out of time, which costs a man.`;
    case 'replay': return 'The striker had no room on the base line, so this board starts again.';
    default: return '';
  }
}

export function status(st, seat, names) {
  const them = names[1 - seat];
  const covered = st.log.some((e) => e.t === 'queenCovered');
  const said = st.log.filter((e) => !(covered && e.t === 'own')).map((e) => event(st, e, names[seat], them, seat)).filter(Boolean);
  // Striker news replaces the plain account of what else went in.
  const lines = said.slice(0, 2);
  if (st.phase === 'place') {
    const n = st.toPlace.length;
    if (st.placing === seat) return [...lines.slice(-1), `Drag ${n === 1 ? `${them}'s man` : `the first of ${them}'s ${n} men`} to a spot in the circle.`].join(' ');
    return [...lines, `${them} is putting ${n === 1 ? 'it' : 'them'} back.`].join(' ');
  }
  if (st.phase !== 'play') return '';
  const text = lines.join(' ');
  const mine = st.turn === seat;
  if (mine && !/[Ss]trike again|Cover her|still have to cover|you break|You break|try left|tries left|now you do/.test(text)) lines.push('Your strike.');
  else if (!mine && !text) lines.push(`${them}'s strike.`);
  return lines.join(' ');
}

const possessive = (name) => (name === 'You' ? 'your' : `${name}'s`);

/** Title and reason for the sheet that closes a board. `seat` null: nobody in particular. */
export function boardResult(st, seat, names) {
  const e = st.end;
  const who = (s) => (s === seat ? 'You' : names[s]);
  const W = who(e.winner), L = who(1 - e.winner), by = e.by === undefined ? '' : who(e.by);
  const over = st.phase === 'matchEnd' || st.phase === 'gameEnd';
  const win = W === 'You' ? 'You win' : `${W} wins`;
  const title = st.phase === 'matchEnd' ? (st.bestOf > 1 ? `${win} the match` : `${win} the game`) : st.phase === 'gameEnd' ? `${win} game ${st.gameNo}` : `${win} the board`;
  let why = '';
  if (e.why === 'cleared') {
    why = `${W} cleared every man. ${L} had ${men(e.points - e.bonus)} left${e.bonus ? `, and the queen adds ${e.bonus}` : ''}.`;
  } else if (e.why === 'bothCleared') {
    why = `The last men on both sides went down together, on ${W === 'You' ? 'your' : `${W}'s`} strike.`;
  } else if (e.why === 'sankTheirLast') {
    why = `${by} pocketed ${possessive(who(1 - e.by))} last man while the queen was still open, which gives the board away.`;
  } else if (e.why === 'queenLeft') {
    why = `${by} pocketed the last man before the queen was covered, which gives the board away.`;
  } else if (e.why === 'bothLastStriker') {
    why = `${by} pocketed the striker along with the last men, which gives the board away.`;
  } else if (e.why === 'concede') {
    why = `${L} conceded.`;
  }
  return { title, why, over };
}
