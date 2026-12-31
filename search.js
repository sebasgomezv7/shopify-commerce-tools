// Adapted from Zenzo's Spanish Shopify search. A suggestion must be
// reversible: ambiguous queries always keep the shopper's original text.
'use strict';

const VolumeSearch = (() => {
  const sizes = new Set([30, 50, 55, 60, 65, 70, 75, 80, 90, 100, 105, 110, 118, 120, 125, 150, 180, 200]);
  const filterKey = 'filter.v.option.tamaño';

  function parse(raw) {
    if (typeof raw !== 'string' || raw.length > 160) return null;
    const query = raw.normalize('NFC').trim().replace(/\s+/g, ' ');
    // Split a compact suffix only after a letter, never inside a number.
    const match = query.match(/^(.{2,75}?)\s+([1-9]\d{1,2})\s*ml\.?$/iu)
      || query.match(/^(.{1,74}\p{L})([1-9]\d{1,2})\s*ml\.?$/iu);
    if (!match || !sizes.has(Number(match[2]))) return null;
    const name = match[1].trim();
    // Avoid splitting kits, tester listings, codes, and multi-volume queries.
    if (!/^[\p{L}\p{N} ’'.&-]+$/u.test(name) || !/\p{L}/u.test(name)) return null;
    if (/(?:\d+\s*ml\b|\b(?:set|kit|tester|original(?:es)?|x)\b|1\.1|\d{6})/iu.test(name)) return null;
    if (/(?:\b\d+\s*[x×]|\d+\s*[-–])$/iu.test(name)) return null;
    return { name, ml: Number(match[2]) };
  }

  function destination(hit) {
    const q = hit.name.includes(' ') ? '"' + hit.name + '"' : hit.name;
    const params = new URLSearchParams({ q, type: 'product', [filterKey]: hit.ml + ' ml' });
    return '/search?' + params.toString();
  }

  // The live theme checked Shopify's returned HTML. Inject a probe instead
  // so offline tests can model an empty grid, ignored filter or network error.
  async function suggest(raw, probe) {
    const hit = parse(raw);
    if (!hit) return null;
    const path = destination(hit);
    try {
      const result = await probe(path);
      if (result?.hasProducts !== true || result.size !== hit.ml + ' ml') return null;
      return { ...hit, path };
    } catch {
      return null;
    }
  }

  // A slow response to a previous keystroke must never replace newer results.
  function latest(probe, render) {
    let version = 0;
    return async raw => {
      const request = ++version;
      const result = await suggest(raw, probe);
      if (version === request) render(result);
    };
  }
  return { parse, destination, suggest, latest };
})();

if (typeof module !== 'undefined') module.exports = VolumeSearch;
