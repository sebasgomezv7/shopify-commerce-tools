// Pure functions shared by the public demo and the offline tests.
'use strict';

const CommerceOps = (() => {
  // Check an offline map of exact storefront paths. No requests or writes.
  function trace(start, redirects, live) {
    const path = [start], seen = new Set(path);
    let next = start;
    while (redirects.has(next)) {
      next = redirects.get(next);
      path.push(next);
      if (seen.has(next)) return {path, state:'loop'};
      seen.add(next);
    }
    if (!live.has(next)) return {path, state:'missing'};
    return {path, state:path.length > 2 ? 'chain' : 'ready'};
  }

  function audit(entries, livePaths) {
    const valid = s => typeof s === 'string' && /^\/(?!\/)[a-zA-Z0-9/_-]*$/.test(s);
    if (!livePaths.every(valid)) throw new TypeError('Expected internal paths');
    const live = new Set(livePaths), redirects = new Map();
    for (const [from, to] of entries) {
      if (!valid(from) || !valid(to) || redirects.has(from) || live.has(from)) {
        throw new Error('Expected a unique retired path and an internal destination');
      }
      redirects.set(from, to);
    }
    return entries.map(([from]) => trace(from, redirects, live));
  }

  // Create a review queue. Approval is explicit and no posting API is involved.
  function plan(items, day, slots = ['08:00','18:00']) {
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day))
        || new Date(day).toISOString().slice(0,10) !== day) throw new Error('Invalid calendar date');
    if (slots.some((s,i) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(s) ||
        (i > 0 && s <= slots[i-1]))) throw new Error('Provide unique slots in time order');
    const used = new Set(), schedule = [], held = [];
    for (const item of items) {
      const id = String(item.id || '').trim().toLowerCase();
      const reason = !id || !String(item.title || '').trim() ? 'Missing details' :
        item.approved !== true ? 'Needs approval' :
        item.captions !== true ? 'Missing captions' :
        used.has(id) ? 'Duplicate asset' :
        schedule.length >= slots.length ? 'Next batch' : '';
      if (reason) held.push({id, title:item.title, reason});
      else {
        used.add(id);
        schedule.push({id, title:item.title, at:day + 'T' + slots[schedule.length] + ':00-05:00'});
      }
    }
    return {timezone:'America/Bogota', schedule, held};
  }

  function metrics(rows) {
    const total = {sessions:0, orders:0, revenue:0, spend:0, cost:0};
    for (const r of rows) {
      for (const key of Object.keys(total)) {
        if (!Number.isSafeInteger(r[key]) || r[key] < 0 ||
            !Number.isSafeInteger(total[key] + r[key])) throw new RangeError('Invalid ' + key);
        total[key] += r[key];
      }
    }
    return {...total,
      conversion:total.sessions ? total.orders / total.sessions : null,
      aov:total.orders ? total.revenue / total.orders : null,
      roas:total.spend ? total.revenue / total.spend : null,
      contribution:total.revenue - total.spend - total.cost};
  }
  return { audit, plan, metrics };
})();
if (typeof module !== 'undefined') module.exports = CommerceOps;
