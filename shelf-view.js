'use strict';
const byId = id=>document.getElementById(id);
const usd = cents => '$' + (cents / 100).toFixed(2);
const loadCatalog = byId('load');
const picker = byId('choose');
const statusLine = byId('state');
let shelf = [];
byId('statement').textContent = Shelf.query;

function render() {
  const product = shelf[picker.selectedIndex];
  if (!product) return;
  const {best,smaller,samePrice,reduction} = Shelf.compare(product);
  const rows = product.variants.map(v=>{
    const row = document.createElement('div');
    row.className = 'row';
    const details = document.createElement('div');
    const label = document.createElement('b');
    label.textContent = v.label;
    const price = document.createElement('p');
    price.textContent = usd(v.cents) + ' per bottle';
    details.append(label,price);
    const unit = document.createElement('strong');
    unit.textContent = usd(v.cents/v.ml) + ' / mL';
    row.append(details,unit);
    return row;
  });
  byId('comparison').replaceChildren(...rows);
  let copy = 'Only one eligible variant. No comparison available.';
  if (product.variants.length > 1) {
    copy = 'Lowest unit price · ' + best.label + ' at ' + usd(best.cents/best.ml) + ' per mL.';
    if (smaller && reduction > 0.0005) {
      copy += ' That’s ' + (reduction*100).toFixed(1) + '% less per mL than the ' + smaller.ml + ' mL bottle.';
    }
  }
  byId('verdict').textContent=copy;
  byId('warning').hidden=!samePrice;
  byId('warning').textContent=samePrice ?
    'Review pricing · Different volumes share a price. Confirm the variant mapping before advertising a saving.' : '';
}
picker.addEventListener('change',render);

loadCatalog.addEventListener('click',async()=>{
  if (loadCatalog.disabled) return;
  shelf=[];
  byId('results').hidden=true;
  byId('preview').hidden=true;
  byId('comparison').replaceChildren();
  picker.replaceChildren();
  byId('metrics').textContent='Waiting for a response…';
  statusLine.setAttribute('role','status');
  statusLine.textContent='Loading the mock.shop catalog…';
  loadCatalog.disabled=true;
  loadCatalog.textContent='Connecting…';
  try {
    const {counts,products}=await Shelf.load();
    shelf=products;
    byId('metrics').textContent=JSON.stringify({...counts,eligibleProducts:products.length,
      samePriceFlags:products.filter(p=>Shelf.compare(p).samePrice).length},null,2);
    if (!products.length) {
      statusLine.textContent='No eligible bottles in this response. Check the counts below or retry.';
      return;
    }
    statusLine.textContent=(counts.partial?'Partial catalog':'Catalog loaded') + ' · ' +
      counts.received + ' products · ' + counts.variants + ' variants · ' + products.length + ' eligible products';
    for (const [i,p] of products.entries()) picker.append(new Option(p.name,String(i)));
    picker.selectedIndex=0;
    byId('results').hidden=false;
    render();
  } catch (error) {
    byId('results').hidden=true;
    statusLine.setAttribute('role','alert');
    statusLine.textContent=error.name==='TimeoutError' ? 'The request timed out. Try again.' :
      'Could not load the sample catalog. Retry or use the offline examples.';
    byId('metrics').textContent='No verified response. No saved prices shown.';
  } finally {
    loadCatalog.disabled=false;
    loadCatalog.textContent=shelf.length ? 'Refresh catalog ↻':'Retry request →';
  }
});
