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
