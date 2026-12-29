// The table's own link, and checks on everything that arrives over it.

import { Link as SharedLink } from '../../shared/link.js';
import { validBiz } from './business.js';

export { newCode, cleanName } from '../../shared/link.js';

export class Link extends SharedLink {
  constructor(code, handlers) { super('breysonlabs-carroms-1', code, handlers); }
}

const num = (v, lim) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= lim;
const list = (a, n, ok) => Array.isArray(a) && a.length === n && a.every(ok);

/** Never trust the shape of what arrives: a broken message must not break the game. */
export function validState(st) {
  if (!st || typeof st !== 'object' || ![1, 2].includes(st.v)) return false;
  const kind = st.kind ?? 'classic', n = st.n ?? 2;
  if (!['classic', 'race', 'points', 'business'].includes(kind) || ![2, 4].includes(n)) return false;
  const business = kind === 'business', points = kind === 'points' || business, sides = points ? n : 2;
  const seat = (v) => Number.isInteger(v) && v >= 0 && v < n, side = (v) => Number.isInteger(v) && v >= 0 && v < sides;
  const flag = (v) => typeof v === 'boolean';
  return num(st.seq, 1e7) && Array.isArray(st.pieces) && st.pieces.length === 19
    && st.pieces.every((p, i) => p && p.id === i && ['w', 'b', 'q'].includes(p.c) && num(p.x, 80) && num(p.y, 80) && flag(p.on))
    && seat(st.turn) && side(st.white) && seat(st.breaker)
    && list(st.scores, sides, (v) => num(v, business ? 1e7 : 2000)) && (!business || validBiz(st.biz, n)) && list(st.games, sides, (v) => num(v, 9))
    && list(st.due, sides, (v) => num(v, 99)) && list(st.opened, sides, flag)
    && (n === 2 || (list(st.away, 4, flag) && seat(st.slot)))
    && ['play', 'place', 'boardEnd', 'gameEnd', 'matchEnd'].includes(st.phase)
    && (['board', 'cover', 'none'].includes(st.queen) || side(st.queen)) && [1, 3].includes(st.bestOf)
    && num(st.boardNo, 999) && num(st.gameNo, 9) && (!points || [1, 3].includes(st.boards))
    && (st.phase !== 'place' || (!points && Array.isArray(st.toPlace) && st.toPlace.length > 0 && seat(st.placing)
      && st.toPlace.every((id) => Number.isInteger(id) && id > 0 && id < 19)))
    && (st.end === null || (typeof st.end === 'object' && (side(st.end.winner) || (points && st.end.winner === null))))
    && Array.isArray(st.log) && st.log.length < (business ? 40 : 12) && st.log.every((e) => e && typeof e.t === 'string' && (e.by === undefined || seat(e.by)));
}

export const validShot = (s) => !!s && num(s.x, 30) && num(s.y, 30) && num(s.vx, 450) && num(s.vy, 450) && (s.grip === undefined || [0, 1, 2, 3, 4].includes(s.grip));
