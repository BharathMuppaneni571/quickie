// Every sentence the players read about the state of play. Each one is written for the
// person reading it: `seat` is the reader.

import { FOUL, VALUE, colourOf, isPairs, kindOf, seatsOf, sideOf } from './rules.js';

const coins = (n) => (n === 1 ? 'one coin' : `${n} coins`);
const colour = (st, seat) => (colourOf(st, seat) === 'w' ? 'white' : 'black');
const PAIR = 'the other pair';

function event(st, e, names, seat) {
  const mine = e.by === seat, points = kindOf(st) === 'points', pairs = isPairs(st);
  const by = names[e.by];                                        // when it wasn't me
  const them = pairs ? PAIR : names[1 - seat];                   // whoever I'm up against, in games with two sides
  const ours = !points && sideOf(st, e.by ?? seat) === sideOf(st, seat);
  switch (e.t) {
    case 'break': {
      const first = st.boardNo === 1 && st.gameNo === 1;
      if (points) return mine ? (first ? 'You won the toss, so you break.' : 'You break.') : `${by}${first ? ' won the toss and' : ''} breaks. Any coin counts, for anyone.`;
      if (mine) return first ? 'You won the toss, so you break with white.' : 'You break with white.';
      return `${by}${first ? ' won the toss and' : ''} breaks. You play ${colour(st, seat)}.`;
    }
    case 'breakAgain': return mine ? `You missed the coins. ${e.left === 1 ? 'One try' : 'Two tries'} left.` : `${by} missed the coins and tries again.`;
    case 'breakPassed':
      if (mine) return `No coins touched, so the break passes to ${names[st.turn]}.`;
      if (st.turn === seat) return `${by} couldn't break, so now you do${points ? '' : `, still with ${colour(st, seat)}`}.`;
      return `${by} couldn't break, so ${names[st.turn]} does.`;
    case 'own': return mine ? `${e.n === 1 ? 'Pocketed' : `Pocketed ${e.n}`}. Strike again.` : `${by} pocketed ${coins(e.n)} and strikes again.`;
    case 'theirs':
      if (mine) return `That was ${them}'s ${e.n === 1 ? 'coin' : 'coins'}.`;
      return `${by} pocketed ${e.n === 1 ? 'one' : e.n} of ${ours ? `${PAIR}'s` : 'your'} coins.`;
    case 'points': return mine ? `${e.n} points. Strike again.` : `${by} won ${e.n} points and strikes again.`;
    case 'queenPoints': return mine ? `The queen is yours: ${e.n} points. Strike again.` : `${by} covered the queen for ${e.n} points and strikes again.`;
    case 'queenDown': return mine ? `The queen is down. Cover her with ${points ? 'any coin' : 'one of your coins'}.` : `${by} has the queen and must cover her now.`;
    case 'queenCovered': return mine ? 'Queen covered. Strike again.' : `${by} covered the queen and strikes again.`;
    case 'queenBack': return 'The queen wasn\'t covered, so she\'s back in the centre.';
    case 'queenEarly': return mine ? 'The queen goes back: pocket one of your own coins first.' : `${by} took the queen too early, so she goes back.`;
    case 'queenOwes': return mine ? 'You still owe a coin, so the queen goes back.' : `${by} still owes a coin, so the queen goes back.`;
    case 'queenStriker': return 'The striker went in with the queen, so she goes back.';
    case 'coverAgain': return mine ? 'You still have to cover the queen.' : `${by} still has to cover the queen.`;
    case 'striker': return mine ? 'You pocketed the striker, which costs a coin.' : `${by} pocketed the striker, which costs a coin.`;
    case 'pointsStriker': return `${mine ? 'You' : by} pocketed the striker, which costs ${FOUL} points${e.back ? `. ${e.back === 1 ? 'That coin goes' : 'Those coins go'} back` : ''}.`;
    case 'forgone': return mine ? `You let ${them} off.` : `${by} let ${ours ? PAIR : 'you'} off.`;
    case 'timeout': {
      const cost = points ? `${FOUL} points` : 'a coin';
      return mine ? `Time ran out, which costs ${cost}.` : `${by} ran out of time, which costs ${cost}.`;
    }
    case 'away': return `${by} is away, so ${pairs && !st.away[(e.by + 2) % 4] ? `${(e.by + 2) % 4 === seat ? 'you play' : `${names[(e.by + 2) % 4]} plays`} for both` : 'the game goes on without them'}.`;
    case 'back': return mine ? 'You\'re in the game now.' : `${by} is in the game now.`;
    case 'noRoom': return 'The striker had no room on the base line, so the turn passes.';
    case 'replay': return 'The striker had no room on the base line, so this board starts again.';
    default: return '';
  }
}

export function status(st, seat, names) {
  const covered = st.log.some((e) => e.t === 'queenCovered');
  let log = st.log.filter((e) => !(covered && e.t === 'own'));
  const won = log.find((e) => e.t === 'points'), queen = log.find((e) => e.t === 'queenPoints');
  if (won && queen) log = log.filter((e) => e !== won).map((e) => (e === queen ? { ...e, n: won.n + VALUE.q } : e));
  // Striker news replaces the plain account of what else went in.
  const lines = log.map((e) => event(st, e, names, seat)).filter(Boolean).slice(0, 2);
  if (st.phase === 'place') {
    const n = st.toPlace.length, whose = isPairs(st) ? PAIR : names[1 - seat];
    if (st.placing === seat) return [...lines.slice(-1), `Drag ${n === 1 ? `${whose}'s coin` : `the first of ${whose}'s ${n} coins`} to a spot in the circle.`].join(' ');
    return [...lines, `${names[st.placing]} is putting ${n === 1 ? 'it' : 'them'} back.`].join(' ');
  }
  if (st.phase !== 'play') return '';
  const text = lines.join(' '), mine = st.turn === seat;
  if (mine && !/[Ss]trike again|Cover her|still have to cover|you break|You break|try left|tries left|now you do/.test(text)) lines.push('Your strike.');
  else if (!mine && (!text || (seatsOf(st) === 4 && !/breaks|tries again|strikes again|must cover|still has to| does\.$/.test(text)))) lines.push(`${names[st.turn]}'s strike.`);
  return lines.join(' ');
}

const possessive = (name) => (name === 'You' ? 'your' : `${name}'s`);
const list = (a) => (a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

/** Everyone who scores together. */
export function sideName(st, side, names) {
  return isPairs(st) ? `${names[side]} and ${names[side + 2]}` : names[side];
}

/** Title and reason for the sheet that closes a board. `seat` null: nobody in particular. */
export function boardResult(st, seat, names) {
  const e = st.end, kind = kindOf(st), pairs = isPairs(st);
  const mySide = seat === null ? null : sideOf(st, seat);
  const who = (side) => (side === mySide ? 'You' : sideName(st, side, names));
  const wins = (name) => (name === 'You' || pairs ? `${name} win` : `${name} wins`);

  if (kind === 'points' && e.why === 'points') {
    const best = Math.max(...st.scores), top = st.scores.flatMap((v, i) => (v === best ? [who(i)] : []));
    const done = st.phase === 'matchEnd', level = top.length > 1;
    if (!done) return { title: `Board ${st.boardNo} of ${st.boards}`, why: level ? `${list(top)} lead together with ${best} points.` : `${top[0]} ${top[0] === 'You' ? 'lead' : 'leads'} with ${best} points.` };
    return { title: level ? 'It\'s a draw' : `${wins(top[0])} the game`, why: level ? `${list(top)} finished level on ${best} points.` : `${top[0]} finished with ${best} points.` };
  }

  const W = who(e.winner), L = kind === 'points' ? names[1 - e.winner] : who(1 - e.winner);
  const by = e.by === undefined ? '' : e.by === seat ? 'You' : names[e.by];
  const win = wins(W);
  const title = st.phase === 'matchEnd' ? (st.bestOf > 1 ? `${win} the match` : `${win} the game`) : st.phase === 'gameEnd' ? `${win} game ${st.gameNo}` : `${win} the board`;
  let why = '';
  if (kind === 'race' && e.why === 'cleared') {
    const gift = sideOf(st, e.by) !== e.winner;
    why = `${gift ? `${by} pocketed ${possessive(W)} last coin.` : `${W} cleared all nine coins.`} ${L} had ${coins(e.points)} left.`;
  } else if (e.why === 'cleared') {
    why = `${W} cleared every coin. ${L} had ${coins(e.points - e.bonus)} left${e.bonus ? `, and the queen adds ${e.bonus}` : ''}.`;
  } else if (e.why === 'bothCleared') {
    why = `The last coins on both sides went down together, on ${possessive(by)} strike.`;
  } else if (e.why === 'sankTheirLast') {
    why = `${by} pocketed ${possessive(who(1 - sideOf(st, e.by)))} last coin while the queen was still open, which gives the board away.`;
  } else if (e.why === 'queenLeft') {
    why = `${by} pocketed the last coin before the queen was covered, which gives the board away.`;
  } else if (e.why === 'bothLastStriker') {
    why = `${by} pocketed the striker along with the last coins, which gives the board away.`;
  } else if (e.why === 'concede') {
    why = `${L === 'You' && seat === null ? names[1 - e.winner] : L} conceded.`;
  }
  return { title, why };
}
