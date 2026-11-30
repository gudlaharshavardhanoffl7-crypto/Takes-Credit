import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSpokenNumber,normalizeUnit,parseLineItems} from '../src/parser.js';
import {OfflineSyncQueue} from '../src/store.js';

const catalog=[
 {id:'almond',name:'badam',aliases:['badampappu','almond'],base_unit:'kg',price_per_unit:800},
 {id:'oil',name:'oil',aliases:['tel'],base_unit:'liter',price_per_unit:180},
 {id:'sugar',name:'sugar',aliases:['chini'],base_unit:'kg',price_per_unit:48},
 {id:'tea',name:'chai',aliases:['chaai'],base_unit:'cup',price_per_unit:12},
 {id:'idli',name:'idli',aliases:['idly'],base_unit:'plate',price_per_unit:35}
];

test('normalizes local fraction vocabulary',()=>{
 assert.equal(normalizeSpokenNumber('paav'),.25); assert.equal(normalizeSpokenNumber('pavu'),.25);
 assert.equal(normalizeSpokenNumber('aadha'),.5); assert.equal(normalizeSpokenNumber('ara'),.5);
 assert.equal(normalizeSpokenNumber('pauna'),.75); assert.equal(normalizeSpokenNumber('sava'),1.25);
 assert.equal(normalizeSpokenNumber('dedh'),1.5); assert.equal(normalizeSpokenNumber('dhai'),2.5);
 assert.equal(normalizeSpokenNumber('2 sava'),3.25);
});
test('converts grams, milliliters and dozens',()=>{
 assert.deepEqual(normalizeUnit('gm'),{unit:'kg',factor:.001});
 assert.deepEqual(normalizeUnit('ml'),{unit:'liter',factor:.001});
 assert.deepEqual(normalizeUnit('dozen'),{unit:'piece',factor:12});
});
test('parses quantity-first alias and line item math',()=>{
 const [line]=parseLineItems('2 kg badampappu',catalog);
 assert.equal(line.product_id,'almond'); assert.equal(line.quantity,2); assert.equal(line.unit_price,800); assert.equal(line.line_total,1600); assert.equal(line.needs_review,false);
});
test('parses Telugu transliteration and regional product aliases',()=>{
 const regional=[{id:'badam',name:'Badam',aliases:['badampappu'],base_unit:'kg',price_per_unit:800}];
 const [line]=parseLineItems('naalugu kilola badampappu',regional);
 assert.equal(line.quantity,4); assert.equal(line.line_total,3200); assert.equal(line.needs_review,false);
});
test('price-first sets spoken amount and computes stock quantity',()=>{
 const [line]=parseLineItems('50 rupees ka tel',catalog);
 assert.equal(line.product_id,'oil'); assert.equal(line.pricing_mode,'PRICE_FIRST'); assert.equal(line.line_total,50); assert.equal(line.quantity,.278);
});
test('parses a mixed dhaba order and gram-to-kilogram math',()=>{
 const order=parseLineItems('do chai, ek plate idli',catalog);
 assert.deepEqual(order.map(x=>x.quantity),[2,1]);
 assert.deepEqual(order.map(x=>x.line_total),[24,35]);
 const grams=parseLineItems('250 g sugar',catalog)[0];
 assert.equal(grams.quantity,.25); assert.equal(grams.line_total,12);
});
test('price-first and quantity-first lines can share one utterance',()=>{
 const order=parseLineItems('50 rupees ka tel, ara kilo sugar',catalog);
 assert.equal(order.length,2); assert.equal(order[0].line_total,50); assert.equal(order[0].quantity,.278);
 assert.equal(order[1].quantity,.5); assert.equal(order[1].line_total,24);
});
test('unknown items and low confidence are flagged for review',()=>{ 
 assert.equal(parseLineItems('1 kg mystery dal',catalog)[0].needs_review,true);
 assert.equal(parseLineItems('1 kg sugar',catalog,.6)[0].needs_review,true);
});
test('offline queue holds work offline and retries failures',async()=>{
 let online=false,fail=true;const q=new OfflineSyncQueue({online:()=>online,send:async()=>{if(fail)throw Error('offline');}});
 q.enqueue({id:'a'}); assert.deepEqual(await q.flush(),{synced:0,pending:1});
 online=true;assert.deepEqual(await q.flush(),{synced:0,pending:1});fail=false;
 assert.deepEqual(await q.flush(),{synced:1,pending:0});
});
