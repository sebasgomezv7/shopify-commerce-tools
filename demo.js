'use strict';

const el = id => document.getElementById(id);
const cop = n => 'COP ' + Math.round(n).toLocaleString('en-US');
const put = (id, value) => { el(id).textContent = value; };
const all = query => [...document.querySelectorAll(query)];

function display(hash) {
  const panels = all('section');
  const active = panels.find(panel => '#' + panel.id === hash) || el('cart');
  for (const panel of panels) panel.hidden = panel !== active;
  for (const link of all('nav a')) {
    if (link.hash === '#' + active.id) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  }
}
for (const link of all('nav a')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null,'',link.hash);
    display(link.hash);
  });
}
window.addEventListener('hashchange', () => display(location.hash));
window.addEventListener('popstate', () => display(location.hash));
display(location.hash);

function choice(id, key, callback) {
  const buttons = all('#' + id + ' button');
  function select(button) {
    for (const b of buttons) b.setAttribute('aria-pressed', String(button === b));
    callback(button.dataset[key]);
  }
  for (const button of buttons) button.onclick = () => select(button);
  select(buttons.find(b => b.getAttribute('aria-pressed') === 'true'));
}

function row(title, detail, value, style = '') {
  const item = document.createElement('div');
  item.className = 'row';
  const copy = document.createElement('div');
  const name = document.createElement('b');
  const notes = document.createElement('p');
  const result = document.createElement('strong');
  name.textContent = title;
  notes.textContent = detail;
  result.textContent = value;
  result.className = style;
  copy.append(name, notes);
  item.append(copy, result);
  return item;
}

const alba = {id:'alba', price:250000, notes:['Iris','Jasmine'], family:'Floral'};
const alternatives = [
  {id:'cielo',name:'Cielo',price:240000,notes:['Iris','Jasmine'],family:'Floral'},
  {id:'bruma',name:'Bruma',price:215000,notes:['Iris'],family:'Floral'},
  {id:'sol',name:'Sol',price:195000,notes:['Jasmine'],family:'Citrus'},
  {id:'luz',name:'Luz',price:208000,notes:['Lily'],family:'Floral'},
  {id:'roble',name:'Roble',price:190000,notes:['Cedar'],family:'Woody'}
].map(p=>({...p,available:true,kind:'retail'}));

function cart() {
  const fee = Number(el('shipping').value);
  const policy = {freeAt:250000,fee};
  const saved = el('favorites').checked ? ['sol'] : [];
  const hits = CartMatches.rank(alternatives,[alba],policy,saved);
  const total = CartMatches.delivered(alternatives[0].price,policy);
  const difference = total - alba.price;
  put('fee',cop(fee));
  el('shipping').setAttribute('aria-valuetext',cop(fee));
  put('cielo','Cielo · ' + cop(total) + ' delivered');
  put('decision', difference > 0 ? 'Over budget' : 'Within budget');
  el('decision').className = difference > 0 ? 'pill bad' : 'pill';
  put('why', difference > 0 ? 'Shipping makes Cielo ' + cop(difference) + ' more expensive than Alba. It drops out of the results.'
    : difference === 0 ? 'Both bottles now cost the same. Cielo qualifies and shares both notes.'
    : 'Cielo saves ' + cop(-difference) + ' and shares both notes with Alba.');
  el('choices').replaceChildren(...hits.map(hit => {
    const reason = hit.shared.length ? 'Shares ' + hit.shared.join(' and ') : 'Same family · ' + hit.product.family;
    return row(hit.product.name + (hit.saved ? ' · Saved' : ''),reason + ' · ' +
      (hit.saving ? 'Save ' + cop(hit.saving) : 'Same total'),cop(hit.total));
  }));
}
el('shipping').oninput = cart;
el('favorites').onchange = cart;
el('boundary').onclick = () => {el('shipping').value='10000';cart();};
cart();

const sizes = new Map([['ambar norte',['50 ml','100 ml']],['alba',['50 ml','100 ml']],
  ['lago',['50 ml']],['cedro',['75 ml']]]);
async function lookup(path) {
  const params = new URLSearchParams(path.split('?')[1]);
  const key = params.get('q').replace(/"/g,'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const size = params.get('filter.v.option.tamaño');
  return {hasProducts:sizes.get(key)?.includes(size) === true,size};
}
const query = el('query');
const suggest = VolumeSearch.latest(lookup, hit => {
  const empty = !query.value.trim();
  put('match',empty ? 'Type a fragrance and size' : hit ? hit.name + ' · ' + hit.ml + ' ml' : 'Keep the original search');
  put('explanation',empty ? 'Try Alba 50 ml or one of the examples above.' : hit ?
    'The sample catalog confirms this size. The search can apply a variant filter.' :
    VolumeSearch.parse(query.value) ? 'This size could not be confirmed. Filtering might hide useful results.' :
    'The query needs to identify a single bottle and size. Kits and mixed sizes stay as typed.');
  el('path').parentElement.hidden = empty;
  put('path',empty ? '' : hit ? hit.path : '/search?' + new URLSearchParams({q:query.value}));
});
query.oninput = () => suggest(query.value);
for (const button of all('#queries button')) {
  button.onclick = () => {query.value=button.textContent;suggest(query.value);};
}
suggest(query.value);

choice('discounts','rate', rate => {
  const rows = Scenarios[rate];
  el('quotes').replaceChildren(...rows.map(q => {
    if (q.status === 'review') return row(q.sku,'Unverified edition or tester. No sealed match.','Review','pill bad');
    const margin = q.profit_cop === 0 ? 'Break-even' : q.promo_pct === '0.0' ?
      (q.profit_cop < 0 ? 'Loss ' : 'Gain ') + cop(Math.abs(q.profit_cop)) :
      (q.status === 'loss' ? 'Loss ' : 'Margin ') + Math.abs(Number(q.promo_pct)) + '%';
    return row(q.sku,q.supplier + ' · Sale ' + cop(q.sale_cop) + ' · Cost ' + cop(q.cost_cop),
      margin, q.status === 'loss' ? 'pill bad' : 'pill');
  }));
  const best = rows.find(x => x.sku === 'ALBA-100');
  put('spread','ALBA-100 · The COP 99,000 quote is the wrong size. ' + best.supplier +
    ' beats the next verified supplier by ' + cop(best.gap_cop) + '.');
});

function respond() {
  const input = el('message').value;
  const reply = ShopAssistant.draft(input,{price:200000,discount:10,eligible:el('eligible').checked,freeAt:250000,fee:15000});
  const labels = {offer:'Welcome offer',support:'Support',review:'Uncertain',delivery:'Delivery'};
  put('intent',labels[reply.intent] + (reply.handoff ? ' · Human review' : ' · Suggested reply'));
  put('draft',reply.reply);
  put('clues',reply.evidence.length ? 'Recognized terms · ' + reply.evidence.join(', ') : 'No familiar terms');
}
el('message').oninput = respond;
el('eligible').onchange = respond;
for(const button of all('#intents button')) {
  button.onclick = () => {el('message').value = button.dataset.message; respond();};
}
respond();
const evaluation = ShopAssistant.checks.map(([text,expected]) => ({
  text,expected,actual:ShopAssistant.predict(text).intent
}));
const passes = evaluation.filter(e=>e.expected===e.actual).length;
put('evaluation',passes + ' of ' + evaluation.length + ' synthetic checks matched · Inspect all');
el('cases').replaceChildren(...evaluation.map(e => row(e.text,'Expected ' + e.expected,e.actual,
  e.actual===e.expected ? 'pill' : 'pill bad')));

choice('maps','map', map => {
  const before = [['/shop','/scents'],['/scents','/collections/all'],['/summer','/sol'],
    ['/sol','/summer'],['/lago','/products/lake']];
  const after = before.map(([path],i) => [path,i<2 ? '/collections/all' : i<4 ? '/products/sol' : '/products/lago']);
  const results = CommerceOps.audit(map === 'before' ? before : after,
    ['/collections/all','/products/sol','/products/lago']);
  put('seoResult',results.filter(x => x.state==='ready').length + ' of 5 legacy paths reach a live page in one hop.');
  el('paths').replaceChildren(...results.map(r => row(r.path[0],r.path.slice(1).join(' → '),
    r.state, r.state === 'ready' ? 'pill' : 'pill bad')));
});

function queue() {
  const clip = (id,title,approved=true,captions=true)=>({id,title,approved,captions});
  const result=CommerceOps.plan([
    clip('A','Three scents for warm days',el('approved').checked),
    clip('B','How to compare sizes',true,el('captioned').checked),
    clip('C','What do fragrance notes mean?'),clip('C','Alternate cut of the same asset'),
    clip('D','Choosing a gift')],'2027-01-05');
  el('slots').replaceChildren(...result.schedule.map(x=>row(x.title,'Ready · Jan 5, 2027',x.at.slice(11,16))));
  el('held').replaceChildren(...result.held.map(x=>row(x.title,'Held',x.reason)));
}
el('approved').onchange=queue;
el('captioned').onchange=queue;
queue();

const channels = [
  {name:'Search',sessions:1800,orders:54,revenue:13500000,cost:8100000,spend:2700000},
  {name:'Social',sessions:3200,orders:64,revenue:12800000,cost:9000000,spend:4200000}
];
choice('channels','channel', name => {
  const subset=channels.filter(c=>name==='All'||c.name===name);
  const m=CommerceOps.metrics(subset);
  const cards=[['Orders / sessions',m.orders+' / '+m.sessions.toLocaleString('en-US')],
    ['Conversion',(m.conversion*100).toFixed(2)+'%'],['Average order',cop(m.aov)],
    ['Return on ad spend',m.roas.toFixed(2)+'×']];
  el('totals').replaceChildren(...cards.map(([label,value])=>{
    const div=document.createElement('div'), title=document.createElement('small'), b=document.createElement('b');
    title.textContent=label;b.textContent=value;div.append(title,b);return div;
  }));
  el('bars').replaceChildren(...[['Sales',m.revenue],['Product cost',m.cost],['Ad spend',m.spend]].map(([label,n])=>{
    const box=row(label,'',cop(n));
    const track=document.createElement('div'),bar=document.createElement('span');
    track.className='bar'; track.style.width='100%';bar.style.width=n*100/m.revenue+'%';
    track.append(bar);box.append(track);return box;
  }));
  put('decisionKpi','Contribution · ' + cop(m.contribution) + '. ' +
    (name === 'Search' ? 'Fewer orders than Social, but a positive contribution.' :
    name === 'Social' ? 'Social generates more orders, but ad spend exceeds gross profit.' :
    'Social has more orders but loses COP 400,000 after ads.'));
});
