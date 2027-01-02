// Exercise the real offline page with no permissions, store API or network calls.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const {readFileSync} = require('node:fs');

async function screen(hash='') {
  const html=readFileSync('index.html','utf8');
  const dom=new JSDOM(html,{runScripts:'outside-only',url:'https://example.org/tools/'+hash});
  const w=dom.window, doc=w.document;
  for (const script of doc.scripts) {
    const name=script.getAttribute('src');
    assert.match(name,/^[a-z]+\.js$/);
    w.eval(readFileSync(name,'utf8')+'\n'+({
      'search.js':'window.VolumeSearch=VolumeSearch;',
      'recommendations.js':'window.CartMatches=CartMatches;',
      'scenarios.js':'window.Scenarios=Scenarios;',
      'assistant.js':'window.ShopAssistant=ShopAssistant;',
      'operations.js':'window.CommerceOps=CommerceOps;'
    }[name]||''));
  }
  const get=selector => doc.querySelector(selector);
  const text=selector => get(selector).textContent;
  const click=selector => get(selector).click();
  const input=(selector,value)=>{
    get(selector).value=value;
    get(selector).dispatchEvent(new w.Event('input'));
  };
  await new Promise(resolve=>setImmediate(resolve));
  return {doc,get,text,click,input};
}

test('each case has a shareable accessible link, defaulting to the cart',async()=>{
  const {doc,get}=await screen();
  assert.equal(get('section:not([hidden])').id,'cart');
  assert.equal(doc.querySelectorAll('nav a').length,7);
  for(const link of doc.querySelectorAll('nav a')) {
    link.click();
    assert.equal(doc.querySelectorAll('section:not([hidden])').length,1);
    assert.equal('#'+get('section:not([hidden])').id,link.hash);
    assert.equal(get('nav a[aria-current]').hash,link.hash);
  }
  const deep=await screen('#sourcing');
  assert.equal(deep.get('section:not([hidden])').id,'sourcing');
});

test('cart explains the boundary, family-only reasons and favorites',async()=>{
  const {text,click,input}=await screen();
  assert.match(text('#decision'),/Over budget/);
  assert.match(text('#choices'),/Same family/);
  click('#boundary');
  assert.match(text('#decision'),/Within/);
  assert.match(text('#choices'),/Cielo/);
  click('#favorites');
  assert.match(text('#choices'),/Saved/);
  input('#shipping','11000');
  assert.doesNotMatch(text('#choices'),/Cielo/);
});

test('an empty search hides the URL and a compact size returns the right option',async()=>{
  const {get,text,input}=await screen('#search');
  assert.match(text('#match'),/100 ml/);
  input('#query','');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(get('#search details').hidden,true);
  input('#query','Alba50ml.');
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(text('#match'),/Alba · 50 ml/);
});

test('discount can turn a profitable sale into a loss',async()=>{
  const {click,text}=await screen('#sourcing');
  assert.match(text('#quotes'),/Loss 2.6%/);
  click('[data-rate="0"]');
  assert.match(text('#quotes'),/Margin 7.6%/);
  assert.match(text('#spread'),/14,000/);
});

test('assistant eligibility gates replies and the demo reports the missed case',async()=>{
  const {click,text}=await screen('#assistant');
  assert.match(text('#draft'),/180.000/);
  click('#eligible');
  assert.match(text('#intent'),/Human review/);
  click('#intents button:last-child');
  assert.match(text('#intent'),/Uncertain/);
  assert.match(text('#evaluation'),/13 of 14/);
});

test('SEO, content and performance panels respond to input',async()=>{
  const {click,text}=await screen();
  assert.match(text('#seoResult'),/1 of 5/);
  click('[data-map="after"]');
  assert.match(text('#seoResult'),/5 of 5/);
  click('#approved');
  assert.match(text('#slots'),/Three scents/);
  click('[data-channel="Social"]');
  assert.match(text('#decisionKpi'),/-400,000/);
  click('[data-channel="All"]');
  assert.match(text('#decisionKpi'),/2,300,000/);
});

function measurement() {
  const {window} = new JSDOM(readFileSync('measurement.html', 'utf8'), {runScripts: 'outside-only'});
  const doc = window.document;
  window.eval(readFileSync(doc.querySelector('script').getAttribute('src'), 'utf8'));
  const fields = [...doc.querySelectorAll('#counts input')];
  const set = (index, value) => {
    fields[index].value = value;
    fields[index].dispatchEvent(new window.Event('input', {bubbles: true}));
  };
  return {set, doc, text: () => doc.querySelector('#results').textContent};
}

test('the funnel example uses exact changes and shows how volume can mask a lower rate', () => {
  const {set, doc, text} = measurement();
  assert.match(text(), /6\.67% → 10\.00%\+3\.33 pp/);
  assert.match(text(), /0\.83% → 1\.67%\+0\.83 pp/);
  set(5, '2');
  assert.match(text(), /0\.83% → 0\.67%−0\.17 pp/);
  doc.querySelector('#reset').click();
  assert.match(text(), /\+0\.83 pp/);
});

test('invalid session counts clear results and recovery supports direct purchases', () => {
  const {set, doc, text} = measurement();
  for (const invalid of ['', '-1', '1.2', '121', '3e2', '1000000000000']) {
    set(2, invalid);
    assert.doesNotMatch(text(), /%/);
    assert.equal(doc.querySelectorAll('[aria-invalid=true]').length, 1);
  }
  set(2, '0');
  assert.match(text(), /0\.00% → 10\.00%/);
  set(1, '0');
  assert.match(text(), /at least one session/);
  set(1, '300');
  assert.equal(doc.querySelectorAll('[aria-invalid=true]').length, 0);
});

test('halfway cases round away from zero, and tiny changes never show signed zero', () => {
  const {set, text} = measurement();
  ['800', '800', '1', '0', '0', '1'].forEach((value, index) => set(index, value));
  assert.match(text(), /0\.13% → 0\.00%−0\.13 pp/);
  assert.match(text(), /0\.00% → 0\.13%\+0\.13 pp/);
  set(0, '100000');
  assert.match(text(), /0\.00% → 0\.00%0\.00 pp/);
});

test('restock lab covers retries, consent and a second variant in the browser', () => {
  const home = new JSDOM(readFileSync('index.html','utf8'));
  assert.ok(home.window.document.querySelector('a[href="restock-lab.html"]'));
  const {window} = new JSDOM(readFileSync('restock-lab.html','utf8'), {runScripts:'outside-only'});
  const doc = window.document;
  const el = id => doc.getElementById(id);
  window.eval(doc.querySelector('script').textContent);
  assert.equal(el('score').textContent, '15/15 checks passed');
  function send(expected, total) {
    doc.querySelector('button[type=submit]').click();
    assert.equal(el('status').textContent, expected);
    assert.equal(el('count').textContent, String(total));
  }
  send('Queued', 1);
  send('Duplicate event', 1);
  el('event').value = 'E02';
  el('seq').value = '2';
  send('Already queued', 1);
  doc.querySelector('button[type=reset]').click();
  assert.equal(el('log').children.length, 0);
  el('opt').checked = false;
  send('No permission', 0);
  doc.querySelector('button[type=reset]').click();
  el('sku').value = 'BLUE-L';
  send('Another variant', 0);
  el('sku').value = 'BLUE-S';
  el('event').value = '<b>literal</b>';
  send('Queued', 1);
  assert.equal(el('log').querySelector('b'), null);
  window.close();
  home.window.close();
});

test('native reset restores the stock form, queue and event history together', () => {
  const {window} = new JSDOM(readFileSync('restock-lab.html', 'utf8'), {runScripts: 'outside-only'});
  const doc = window.document;
  const el = id => doc.getElementById(id);
  const form = el('controls');
  // Browsers expose controls by name or ID on their form. A control called
  // "reset" hides the form method in Chrome even when a DOM emulator allows it.
  assert.equal(form.elements.namedItem('reset'), null);
  const reset = form.querySelector('button[type=reset]');
  assert.ok(reset);
  window.eval(doc.querySelector('script').textContent);
  const process = () => form.querySelector('button[type=submit]').click();
  process();
  assert.equal(el('count').textContent, '1');
  el('event').value = 'E02';
  el('seq').value = '2';
  el('before').value = '3';
  el('after').value = '5';
  el('sku').value = 'BLUE-L';
  el('opt').checked = false;
  reset.click();
  assert.deepEqual(['event','seq','before','after','sku'].map(id => el(id).value),
    ['E01', '1', '0', '3', 'BLUE-S']);
  assert.equal(el('opt').checked, true);
  assert.equal(el('log').children.length, 0);
  assert.equal(el('count').textContent, '0');
  assert.equal(el('status').textContent, 'Ready');
  process();
  assert.equal(el('status').textContent, 'Queued');
  assert.equal(el('count').textContent, '1');
  form.reset();
  assert.equal(el('status').textContent, 'Ready');
  assert.equal(el('count').textContent, '0');
  assert.equal(el('log').children.length, 0);
  window.close();
});
