'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {JSDOM}=require('jsdom');
const shelf=require('./storefront.js');
const sku = (ml,amount,extra={})=>({
  title:ml+' mL',availableForSale:true,price:{amount,currencyCode:'USD'},
  selectedOptions:[{name:'Size',value:ml+' mL'}],...extra
});
const reply=(nodes,hasNextPage=false)=>({data:{products:{
  pageInfo:{hasNextPage:false},
  nodes:[{title:'Sample',variants:{nodes,pageInfo:{hasNextPage}}}]
}}});

test('accept only positive USD quotes with cent precision and a size expressed in mL',()=>{
  const quote=amount=>shelf.usdCents({amount,currencyCode:'USD'});
  assert.equal(quote('28.000'),2800);
  assert.equal(quote('28.5'),2850);
  for (const bad of ['0.00','1.001','1e3','-2.00','USD 28',null]) assert.equal(quote(bad),null);
  assert.equal(shelf.usdCents({amount:'1',currencyCode:'CAD'}),null);
  assert.equal(shelf.volume({selectedOptions:[{name:'Size',value:'1.7 fl oz'}]}),null);
  assert.equal(shelf.volume({selectedOptions:42}),null);
});

test('compare exact ratios and flag identical prices across different sizes',()=>{
  const {products}=shelf.summarize(reply([sku(10,'28.0'),sku(50,'28')]));
  const result=shelf.compare(products[0]);
  assert.equal(result.best.ml,50);
  assert.equal(result.samePrice,true);
  assert.equal(result.reduction,0.8);
  const tie=shelf.summarize(reply([sku(25,'10.01'),sku(50,'20.01')]));
  assert.equal(shelf.compare(tie.products[0]).best.ml,50);
});

test('skip unavailable or unsupported quotes and mark truncated pages',()=>{
  const r=shelf.summarize(reply([sku(10,'20',{availableForSale:false}),sku(20,'0'),sku(50,'20')],true));
  assert.equal(r.counts.unavailable,1);
  assert.equal(r.counts.unsupported,1);
  assert.equal(r.counts.partial,true);
  assert.equal(shelf.compare(r.products[0]).reduction,null);
  assert.equal(shelf.summarize(reply([])).products.length,0);
});

test('send only the fixed query to the demo store and handle failed responses',async()=>{
  await shelf.load(async(url,options)=>{
    assert.equal(url,'https://cosmic-perfumes-muse.mock.shop/api');
    assert.equal(options.credentials,'omit');
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.deepEqual(Object.keys(options.headers),['Content-Type']);
    assert.deepEqual(JSON.parse(options.body),{query:shelf.query});
    assert.match(shelf.query,/^query FragranceShelf/);
    return {ok:true,json:async()=>reply([])};
  });
  await assert.rejects(shelf.load(async()=>({ok:false,status:503})),/503/);
  assert.throws(()=>shelf.summarize({...reply([]),errors:[{message:'bad field'}]}));
});

test('a request needs a click and a failed refresh never leaves a previous price on screen',async()=>{
  const {window:w}=new JSDOM(readFileSync('storefront.html','utf8'),{runScripts:'outside-only'});
  let calls=0;
  w.fetch=async()=>{
    calls++;
    return calls===1?{ok:true,json:async()=>reply([sku(10,'28'),sku(50,'28')])}:{ok:false,status:500};
  };
  w.eval(readFileSync('storefront.js','utf8')+'\nwindow.Shelf=Shelf;');
  w.eval(readFileSync('shelf-view.js','utf8'));
  const el=id=>w.document.getElementById(id);
  assert.equal(calls,0);
  const click=async()=>{el('load').click();await new Promise(resolve=>setImmediate(resolve));};
  await click();
  assert.equal(el('results').hidden,false);
  assert.match(el('comparison').textContent,/\$0\.56/);
  assert.equal(el('warning').hidden,false);
  await click();
  assert.equal(el('results').hidden,true);
  assert.equal(el('comparison').textContent,'');
  assert.equal(el('load').disabled,false);
  assert.equal(calls,2);
  w.close();
});
