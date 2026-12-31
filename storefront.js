// A read-only Storefront API example. Only the fixed query below leaves the browser.
'use strict';

const Shelf = (() => {
  const endpoint = 'https://cosmic-perfumes-muse.mock.shop/api';
  const query = `query FragranceShelf {
  products(first: 30) {
    nodes {
      title
      variants(first: 12) {
        nodes {
          title
          availableForSale
          price { amount currencyCode }
          selectedOptions { name value }
        }
        pageInfo { hasNextPage }
      }
    }
    pageInfo { hasNextPage }
  }
}`;

  // Keep the API's currency separate from the COP used by the local examples.
  function usdCents(price) {
    if (price?.currencyCode !== 'USD' || typeof price.amount !== 'string') return null;
    const m = price.amount.match(/^(\d{1,9})(?:\.(\d{1,2})0*)?$/);
    if (!m) return null;
    const value = Number(m[1]) * 100 + Number((m[2] || '').padEnd(2,'0'));
    return value > 0 ? value : null;
  }

  function volume(variant) {
    if (!Array.isArray(variant?.selectedOptions)) return null;
    const field = variant.selectedOptions.find(x => /^size$/i.test(x?.name));
    const m = String(field?.value || '').trim().match(/^([1-9]\d{0,3})\s*ml$/i);
    return m ? Number(m[1]) : null;
  }

  function summarize(response) {
    const connection = response?.data?.products;
    if (response?.errors?.length || !Array.isArray(connection?.nodes)) {
      throw new Error('The Storefront API did not return a complete response.');
    }
    const products = [];
    const counts = {received:connection.nodes.length, variants:0, unavailable:0,
      unsupported:0, partial:connection.pageInfo?.hasNextPage !== false};
    for (const item of connection.nodes) {
      const candidates = [];
      if (!Array.isArray(item?.variants?.nodes)) {
        throw new Error('A product is missing its variants.');
      }
      if (item.variants.pageInfo?.hasNextPage !== false) counts.partial=true;
      for (const variant of item.variants.nodes) {
        counts.variants++;
        if (variant?.availableForSale !== true) { counts.unavailable++; continue; }
        const cents = usdCents(variant.price);
        const ml = volume(variant);
        if (!ml || !cents || !item.title) { counts.unsupported++; continue; }
        candidates.push({label:variant.title || ml + ' mL', ml, cents});
      }
      // Cross multiplication avoids ranking unit prices rounded to the same cent.
      candidates.sort((a,b) => a.cents*b.ml - b.cents*a.ml || a.cents-b.cents);
      if (candidates.length) products.push({name:item.title, variants:candidates});
    }
    return {counts, products};
  }

  function compare(product) {
    const [best] = product.variants;
    const smaller = product.variants.filter(v=>v.ml < best.ml)
      .sort((a,b)=>a.ml-b.ml || a.cents-b.cents)[0];
    const samePrice = product.variants.some(v=>v.ml!==best.ml && v.cents===best.cents);
    const reduction = smaller ? 1 - (best.cents * smaller.ml) / (smaller.cents * best.ml) : null;
    return {best, smaller, samePrice, reduction};
  }

  async function load(request = fetch) {
    const response = await request(endpoint, {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({query}),
      credentials:'omit', referrerPolicy:'no-referrer', redirect:'error',
      signal:AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error('Storefront returned HTTP ' + response.status);
    return summarize(await response.json());
  }

  return {endpoint,query,usdCents,volume,summarize,compare,load};
})();

if (typeof module !== 'undefined') {
  module.exports = Shelf;
  if (require.main === module) Shelf.load().then(({counts,products})=>{
    if (!products.length) throw new Error('No eligible variants returned');
    const flags = products.filter(p=>Shelf.compare(p).samePrice).length;
    console.log(JSON.stringify({ ...counts, eligibleProducts:products.length, samePriceFlags:flags },null,2));
  }).catch(e=>{console.error(e.message);process.exitCode=1;});
}
