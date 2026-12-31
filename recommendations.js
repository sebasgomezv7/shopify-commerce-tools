// A cart line is a reference for a standalone alternative. Prices are whole COP.
'use strict';

const CartMatches = (() => {
  function fold(text) {
    return String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
  }
  function noteSet(notes) {
    const values = (notes || []).map(fold);
    const missing = new Set(['', 'n/a', 'sin datos', 'no disponible', 'sin definir']);
    return new Set(values.filter(value => !missing.has(value)));
  }
  const validPrice = n => Number.isSafeInteger(n) && n > 0;

  function delivered(price, rule) {
    if (!validPrice(price) || !validPrice(rule.freeAt) ||
        !Number.isSafeInteger(rule.fee) || rule.fee < 0 ||
        !Number.isSafeInteger(price + rule.fee)) {
      throw new RangeError('Expected whole COP and a nonnegative shipping fee');
    }
    return price + (price < rule.freeAt ? rule.fee : 0);
  }

  function compare(product, reference, policy, saved) {
    if (product.price > reference.price) return null;
    const total = delivered(product.price, policy);
    const budget = delivered(reference.price, policy);
    if (total > budget) return null;

    const a = fold(product.audience), b = fold(reference.audience);
    if (a && b && a !== b && a !== 'unisex' && b !== 'unisex') return null;
    const notes = noteSet(reference.notes);
    const shared = [...noteSet(product.notes)].filter(note => notes.has(note));
    const family = fold(product.family);
    const sameFamily = Boolean(family) && family === fold(reference.family);
    if (!shared.length && !sameFamily) return null;

    // Cap the note bonus so long product descriptions do not dominate.
    const score = Math.min(shared.length, 3) * 5 + (sameFamily ? 7 : 0) +
      (saved ? 2 : 0) + (a && a === b ? 2 : 0) + (1 - product.price / reference.price);
    return { product, reference: reference.id, total, saving: budget - total,
      shared, sameFamily, saved, score };
  }

  function rank(products, cart, policy, favorites = []) {
    const basket = new Set(cart.map(item => item.id));
    const refs = cart.filter(item => item.id && validPrice(item.price));
    const saved = new Set(favorites);
    const best = new Map();
    for (const product of products) {
      if (!product.id || basket.has(product.id) || product.available !== true ||
          product.kind !== 'retail' || !validPrice(product.price)) continue;
      for (const ref of refs) {
        const hit = compare(product, ref, policy, saved.has(product.id));
        if (!hit) continue;
        const last = best.get(product.id);
        if (!last || hit.score > last.score || (hit.score === last.score && hit.total < last.total)) {
          best.set(product.id, hit);
        }
      }
    }
    return [...best.values()].sort((a, b) => b.score - a.score || a.total - b.total ||
      a.product.id.localeCompare(b.product.id, 'en'));
  }

  return { rank, delivered };
})();

if (typeof module !== 'undefined') module.exports = CartMatches;
