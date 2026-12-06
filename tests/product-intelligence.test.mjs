import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const html=await readFile(new URL('../pages/product-intelligence.html',import.meta.url),'utf8');
const js=await readFile(new URL('../js/modules/product-intelligence.js',import.meta.url),'utf8');
test('product intelligence page exposes catalog, stock, price and variant insights',()=>{
 for(const id of ['piTotal','piPublished','piPending','piNew','piOut','piLow','piFeatured','piDeals','piModeration','piStock','piPrices','piCategories','piVariants','piActiveVariants','piBalances','piReorder']) assert.match(html,new RegExp('id="'+id+'"'));
});
test('product intelligence reads only verified product and inventory fields',()=>{
 for(const table of ['products','product_variants','inventory_stock_balances']) assert.ok(js.includes("fetchAll(c,'"+table+"'"));
 assert.match(js,/moderation_status/);assert.match(js,/stock_quantity/);assert.match(js,/quantity_available/);assert.match(js,/reorder_level/);
 assert.match(js,/auth\.getSession/);assert.match(js,/profile/);assert.match(js,/DATA SOURCE UNAVAILABLE/);
 assert.doesNotMatch(js,/\.insert\(|\.update\(|\.upsert\(|\.delete\(/);
});
test('product intelligence has bounded pagination and no sample data',()=>{
 assert.match(js,/from<20000/);assert.match(js,/range\(from,from\+999\)/);assert.doesNotMatch(js,/sampleData|mockData|demoProducts/i);
});