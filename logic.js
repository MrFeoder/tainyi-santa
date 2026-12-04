const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[c]);
}

export function derange(ids, random = Math.random) {
  if (ids.length < 2) return null;
  for (let attempt = 0; attempt < 2000; attempt++) {
    const target = shuffle(ids.slice(), random);
    if (target.every((id, i) => id !== ids[i])) return target;
  }
  return ids.slice(1).concat(ids[0]);
}

function shuffle(items, random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return items;
}

export function generateGameId(bytes) {
  const values = bytes || globalThis.crypto.getRandomValues(new Uint8Array(12));
  let id = '';
  for (const value of values) id += ALPHABET[value % ALPHABET.length];
  return id;
}
