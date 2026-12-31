'use strict';

const byId = id => document.getElementById(id);
const money = n => 'COP ' + n.toLocaleString('en-US');

function buttons(selector, onClick) {
  const group = document.querySelectorAll(selector);
  for (const button of group) {
    button.addEventListener('click', () => {
      for (const item of group) item.setAttribute('aria-pressed', String(item === button));
      onClick(button);
    });
  }
}

buttons('[data-target]', button => {
  for (const panel of document.querySelectorAll('section')) {
    panel.hidden = panel.id !== button.dataset.target;
  }
});

// The mock only confirms variants it knows about, just like a store adapter
// should only confirm filters that came back with a populated product grid.
const variants = new Map([
  ['ambar norte', ['50 ml', '100 ml']],
  ['alba', ['50 ml', '100 ml']],
  ['lago', ['50 ml']],
  ['cedro', ['75 ml']],
]);

async function lookup(path) {
  const params = new URLSearchParams(path.split('?')[1]);
  const key = params.get('q').replace(/"/g, '').normalize('NFD')
    .replace(/\p{M}/gu, '').toLowerCase();
  const size = params.get('filter.v.option.tamaño');
  return { hasProducts: variants.get(key)?.includes(size) === true, size };
}

const query = byId('query');
const search = VolumeSearch.latest(lookup, hit => {
  byId('match').textContent = hit ? hit.name + ' · ' + hit.ml + ' ml' : 'Keep the original search';
  byId('explanation').textContent = hit
    ? 'The sample catalog confirms this size. Shopify can apply the filter below.'
    : VolumeSearch.parse(query.value)
      ? 'The catalog could not confirm that size. Filtering could hide useful results.'
      : 'Try a single fragrance followed by its size in ml. Kits and mixed sizes stay as typed.';
  byId('path').textContent = hit ? hit.path : '/search?' + new URLSearchParams({ q: query.value });
});
query.addEventListener('input', () => search(query.value));
for (const button of document.querySelectorAll('#search .chips button')) {
  button.addEventListener('click', () => {
    query.value = button.textContent;
    search(query.value);
  });
}
search(query.value);

function row(title, detail, value, style = '') {
  const container = document.createElement('div');
  container.className = 'row';
  const copy = document.createElement('div');
  const name = document.createElement('b');
  const notes = document.createElement('p');
  const price = document.createElement('strong');
  name.textContent = title;
  notes.textContent = detail;
  price.textContent = value;
  price.className = style;
  copy.append(name, notes);
  container.append(copy, price);
  return container;
}

const alba = { id: 'alba', price: 250000, notes: ['Iris', 'Jasmine'], family: 'Floral' };
const alternatives = [
  { id: 'cielo', name: 'Cielo', price: 240000, notes: ['Iris', 'Jasmine'], family: 'Floral' },
  { id: 'bruma', name: 'Bruma', price: 215000, notes: ['Iris'], family: 'Floral' },
  { id: 'sol', name: 'Sol', price: 195000, notes: ['Jasmine'], family: 'Citrus' },
  { id: 'roble', name: 'Roble', price: 190000, notes: ['Cedar'], family: 'Woody' },
].map(product => ({ ...product, available: true, kind: 'retail' }));

function compareCart() {
  const fee = Number(byId('shipping').value);
  const policy = { freeAt: 250000, fee };
  byId('fee').textContent = money(fee);
  const hits = CartMatches.rank(alternatives, [alba], policy);
  byId('choices').replaceChildren(...hits.map(hit => row(hit.product.name,
    'Shares ' + hit.shared.join(' and ') + ' · ' +
    (hit.saving ? 'Save ' + money(hit.saving) : 'Same total'), money(hit.total))));
  const total = CartMatches.delivered(alternatives[0].price, policy);
  byId('why').textContent = total > alba.price
    ? 'Cielo costs COP 240,000 before shipping. At ' + money(total) +
      ' delivered, it exceeds the budget. Lower shipping to COP 10,000 to include it.'
    : 'Cielo now fits the budget. It ranks first because both the notes and the family match.';
}
byId('shipping').addEventListener('input', compareCart);
compareCart();

function showQuotes(rate) {
  byId('quotes').replaceChildren(...Scenarios[rate].map(quote => {
    if (quote.status === 'review') {
      return row(quote.sku, 'No verified sealed match', 'Review', 'status warn');
    }
    return row(quote.sku, quote.supplier + ' · Sale ' + money(quote.sale_cop),
      quote.promo_pct + '% margin', quote.status === 'loss' ? 'status loss' : 'status');
  }));
}
buttons('[data-discount]', button => showQuotes(button.dataset.discount));
showQuotes(10);
