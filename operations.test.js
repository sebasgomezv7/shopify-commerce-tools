'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {audit, plan, metrics} = require('./operations.js');
const assistant = require('./assistant.js');

test('redirect audit distinguishes a chain, direct mapping, loop and missing page', () => {
  const rows = audit([['/a','/b'],['/b','/c'],['/x','/y'],['/y','/x'],['/z','/k']],['/c']);
  assert.deepEqual(rows.map(x=>x.state),['chain','ready','loop','loop','missing']);
  assert.deepEqual(rows[0].path,['/a','/b','/c']);
  assert.deepEqual(rows[2].path,['/x','/y','/x']);
});

test('prevents duplicate sources, active sources and off-site redirects', () => {
  for (const list of [[['/a','/x'],['/a','/z']],[['/live','/x']],[['/a','//example.org']]]) {
    assert.throws(() => audit(list, ['/live']));
  }
});

test('only complete and approved assets can fill a slot once', () => {
  const post = {id:'A', title:'Guide', approved:true, captions:true};
  const queue = plan([{...post,approved:false},post,{...post,id:' a '},
    {...post,id:'B',captions:false},{...post,id:'C'},{...post,id:'D'}], '2027-01-05');
  assert.deepEqual(queue.schedule.map(x=>x.at),['2027-01-05T08:00:00-05:00','2027-01-05T18:00:00-05:00']);
  assert.deepEqual(queue.held.map(x=>x.reason),['Needs approval','Duplicate asset','Missing captions','Next batch']);
});

test('rejects impossible dates, unsorted slots and duplicates', () => {
  assert.throws(() => plan([], '2027-02-29'));
  for (const slots of [['18:00','08:00'],['08:00','08:00'],['28:00']]) {
    assert.throws(() => plan([], '2027-01-05',slots));
  }
});

test('weighted metrics use aggregate denominators and keep zero spend undefined', () => {
  const first={sessions:100,orders:10,revenue:1000,cost:500,spend:200};
  const next={sessions:900,orders:20,revenue:2000,cost:1100,spend:400};
  const result=metrics([first,next]);
  assert.deepEqual([result.conversion,result.aov,result.roas,result.contribution],[0.03,100,5,800]);
  assert.equal(metrics([]).conversion,null);
  assert.equal(metrics([{...first,spend:0}]).roas,null);
  assert.throws(()=>metrics([{...first,cost:-1}]));
});

const policy={price:200000,discount:10,eligible:true,freeAt:250000,fee:15000};
test('the model never sets the price or assumes first-order eligibility', () => {
  const text='¿Hay descuento de bienvenida?';
  assert.equal(assistant.draft(text,policy).sale,180000);
  for(const eligible of [null,'true',false,undefined]) {
    assert.equal(assistant.draft(text,{...policy,eligible}).sale,undefined);
  }
  assert.equal(assistant.draft(text,{...policy,discount:120}).handoff,true);
});

test('mixed promotions, billing disputes and unrelated messages go to a person',()=>{
  for(const text of ['Descuento y envío gratis','Me cobraron el envío','¿Qué perfume compro?']) {
    assert.equal(assistant.draft(text,policy).handoff,true);
  }
});

test('negative customer messages are never treated as fresh sales leads',()=>{
  for(const text of ['No soy cliente nuevo pero quiero descuento', 'No me llega',
    'Me estafaron con la promoción', 'Tengo problemas con la oferta de descuento',
    'No me funciona el cupón de descuento', 'Ya usé el descuento de bienvenida']) {
    const reply=assistant.draft(text,policy);
    assert.equal(reply.handoff,true,text);
    assert.equal(reply.sale,undefined);
  }
});

test('fixed evaluation includes an unknown phrase and stays separate from training',()=>{
  const train = new Set(Object.values(assistant.examples).flat());
  for (const [msg] of assistant.checks) assert.ok(!train.has(msg));
  const hits = assistant.checks.filter(([msg,expected])=>assistant.predict(msg).intent===expected);
  assert.ok(hits.length >= 13);
  assert.equal(assistant.draft('¿Por qué el transportista no vino ayer?',policy).handoff,true);
});
