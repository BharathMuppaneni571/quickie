// Choosing colours, for every game. A game keeps one list: for each seat, the number of its colour. Nobody shares one.

const valid = (n, total) => Number.isInteger(n) && n >= 0 && n < total;
/** Is this a whole list of colours, each used once? What other phones send goes through here. */
export const areDyes = (list, seats, total) => Array.isArray(list) && list.length === seats && list.every((n) => valid(n, total)) && new Set(list).size === seats;
export const isDye = valid;

/** Everyone the colour they asked for, whoever comes first; the rest go to whoever is left. `asked` is a list of [seat, colour]. */
export function deal(asked, seats, total) {
  const out = Array(seats).fill(null), free = (c) => valid(c, total) && !out.includes(c);
  for (const [seat, c] of asked) if (free(c)) out[seat] = c;
  for (let s = 0; s < seats; s++) out[s] ??= [s, ...Array(total).keys()].find(free);
  return out;
}

/** A row of colours to pick from: `mine` is ringed, the `closed` ones are somebody else's. */
export function swatches({ label, name, colours, mine, closed = [], pick }) {
  const row = document.createElement('div'), says = document.createElement('span');
  row.className = 'dyes'; row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', label); says.textContent = label;
  row.append(says, ...colours.map((c, k) => {
    const l = document.createElement('label'), r = document.createElement('input'), dot = document.createElement('i'), gone = closed.includes(k);
    r.type = 'radio'; r.name = name; r.value = k; r.checked = k === mine; r.disabled = gone; r.setAttribute('aria-label', gone ? `${c.name}, taken` : c.name); dot.style.background = c.paint;
    r.addEventListener('change', () => pick(k)); l.append(r, dot); return l;
  }));
  return row;
}
/** Show rows of colours, keeping the focus where it was. */
export function showSwatches(holder, rows) {
  const at = holder.contains(document.activeElement) ? document.activeElement.name : null;
  holder.replaceChildren(...rows.map(swatches)); if (at) holder.querySelector(`[name="${at}"]:checked`)?.focus();
}
