// Board geometry in centimetres, origin at the centre of the board.
// Places are quarter turns: 0 sits at the bottom (positive y), 1 on their right (positive x),
// 2 at the top and 3 on the left. Two players take places 0 and 2.
// Sizes follow Section I of the Laws of Carrom; see README.md.

export const HALF = 37;                 // playing surface is 74 x 74
export const FRAME = 5.4;               // drawn frame (real ones are 6.35 to 7.6)
export const POCKET_R = 2.225;          // 4.45 across
export const POCKET_AT = HALF - POCKET_R;
export const MAN_R = 1.55;
export const MAN_MASS = 5.25;
export const STRIKER_R = 2.06;
export const STRIKER_MASS = 15;

export const BASE_LOWER = 10.15;        // lower base line to the frame
export const BASE_GAP = 3.18;           // between the two base lines
export const BASE_Y = HALF - BASE_LOWER - BASE_GAP / 2;
export const BASE_CIRCLE_R = 1.59;
export const BASE_CIRCLE_RED_R = 1.27;
export const BASE_CIRCLE_X = 23.5 - BASE_CIRCLE_R;   // 47 cm line, circles close the ends
export const BASE_FREE_X = BASE_CIRCLE_X - BASE_CIRCLE_R - STRIKER_R; // clear of the circles

export const CENTRE_R = 1.59;
export const OUTER_R = 8.5;

export const POCKETS = [
  { x: -POCKET_AT, y: -POCKET_AT }, { x: POCKET_AT, y: -POCKET_AT },
  { x: -POCKET_AT, y: POCKET_AT }, { x: POCKET_AT, y: POCKET_AT },
];

const COS = [1, 0, -1, 0], SIN = [0, 1, 0, -1];
/** From a player's own view (x to their right, y towards them) to the board, without rounding. */
export const fromPlace = (place, x, y) => ({
  x: x * COS[place] + y * SIN[place] + 0, y: y * COS[place] - x * SIN[place] + 0,
});
/** Where the striker stands: `along` is how far right of the middle of that player's base line. */
export const baseSpot = (place, along) => fromPlace(place, along, BASE_Y);

/** The opening arrangement (Law 41): queen, a ring of six, then a ring of twelve
 *  with whites forming a Y. Colours alternate all the way round both rings. */
export function openingPieces() {
  const pieces = [{ id: 0, c: 'q', x: 0, y: 0, on: true }];
  const d = MAN_R * 2 + 0.004;
  const h = 0.8660254037844386;
  // Unit steps around a hexagon, written out so every browser agrees to the last digit.
  const hex = [[0, -1], [h, -0.5], [h, 0.5], [0, 1], [-h, 0.5], [-h, -0.5]];
  let id = 1;
  hex.forEach(([ux, uy], i) => {
    pieces.push({ id: id++, c: i % 2 ? 'b' : 'w', x: ux * d, y: uy * d, on: true });
  });
  hex.forEach(([ux, uy], i) => {
    const [vx, vy] = hex[(i + 1) % 6];
    pieces.push({ id: id++, c: 'w', x: ux * d * 2, y: uy * d * 2, on: true });
    pieces.push({ id: id++, c: 'b', x: (ux + vx) * d, y: (uy + vy) * d, on: true });
  });
  return pieces;
}

const clear = (pieces, x, y, r, gap = 0) => pieces.every((p) => {
  if (!p.on) return true;
  const dx = p.x - x, dy = p.y - y, s = MAN_R + r + gap;
  return dx * dx + dy * dy >= s * s;
});

/** Law 130: touch both base lines, and either cover a base circle fully or stay off it. */
export function strikerSpotLegal(pieces, place, along) {
  const ax = Math.abs(along);
  const onCircle = Math.abs(ax - BASE_CIRCLE_X) < 1e-6;
  if (!onCircle && ax > BASE_FREE_X + 1e-9) return false;
  const at = baseSpot(place, along);
  return clear(pieces, at.x, at.y, STRIKER_R);
}

/** Snap to the nearest spot on the base line the striker may stand on, or null (Law 142). */
export function snapStriker(pieces, place, want) {
  const best = { x: null, d: Infinity };
  const consider = (x) => {
    const d = Math.abs(x - want);
    if (d < best.d && strikerSpotLegal(pieces, place, x)) { best.x = x; best.d = d; }
  };
  consider(-BASE_CIRCLE_X);
  consider(BASE_CIRCLE_X);
  consider(Math.max(-BASE_FREE_X, Math.min(BASE_FREE_X, want)));
  if (best.d > 0) {
    for (let i = 0; i <= 732; i++) consider(-BASE_FREE_X + (BASE_FREE_X * 2 * i) / 732);
  }
  return best.x;
}

/** Law 89 and Interpretation 9: wholly inside the outer circle, clear of the centre
 *  circle, and not disturbing any other man. */
export function dueSpotLegal(pieces, x, y) {
  const r2 = x * x + y * y;
  const out = OUTER_R - MAN_R, inn = CENTRE_R + MAN_R;
  return r2 <= out * out + 1e-9 && r2 >= inn * inn - 1e-9 && clear(pieces, x, y, MAN_R);
}

export function anyDueSpot(pieces, near = { x: 0, y: 0 }) {
  let best = null, bd = Infinity;
  for (let y = -7; y <= 7; y += 0.2) {
    for (let x = -7; x <= 7; x += 0.2) {
      if (!dueSpotLegal(pieces, x, y)) continue;
      const d = (x - near.x) ** 2 + (y - near.y) ** 2;
      if (d < bd - 1e-9) { bd = d; best = { x, y }; }
    }
  }
  return best;
}

/** Laws 93 and 94: the queen returns to the centre, or as near to it as she fits. */
export function centreSpot(pieces) {
  if (clear(pieces, 0, 0, MAN_R)) return { x: 0, y: 0 };
  let best = null, bd = Infinity;
  for (let y = -12; y <= 12; y += 0.1) {
    for (let x = -12; x <= 12; x += 0.1) {
      const d = x * x + y * y;
      if (d < bd - 1e-9 && clear(pieces, x, y, MAN_R)) { bd = d; best = { x, y }; }
    }
  }
  return best;
}
