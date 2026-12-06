(() => {
'use strict';
const $=id=>document.getElementById(id),db=()=>window.ZUNE_CORE?.db?.();
let loaded=false,loading=false,warehouses=[],products=[],variants=[],profiles=new Map(),stores=new Map(),cycleId=null;
const nameFor=owner=>stores.get(String(owner))?.store_name||profiles.get(String(owner))?.full_name||profiles.get(String(owner))?.email||'Seller';
const productFor=id=>products.find(p=>p.id===id)||{},variantFor=id=>variants.find(v=>v.id===id)||{},warehouseFor=id=>warehouses.find(w=>w.id===id)||{};
function notice(message,error=false){const el=$('inventoryAdminAlert');if(el){el.textContent=message;el.className='inventory-admin-alert show '+(error?'error':'success')}}
function cell(row,value){const td=document.createElement('td');td.textContent=value??'—';row.append(td)}
function render(data){
 const alerts=$('invReorderAlerts');alerts.replaceChildren();
 if(!data.alerts.length){const p=document.createElement('p');p.className='empty-state';p.textContent='No open low-stock alerts.';alerts.append(p)}
 data.alerts.forEach(a=>{const row=document.createElement('div'),meta=document.createElement('div'),title=document.createElement('strong'),sub=document.createElement('small'),qty=document.createElement('span'),btn=document.createElement('button'),p=productFor(a.product_id),v=variantFor(a.variant_id),w=warehouseFor(a.warehouse_id);row.className='inv-alert-row';title.textContent=(p.title||'Product')+(v.label?' · '+v.label:'');sub.textContent=nameFor(a.owner_id)+' · '+(w.name||'Warehouse')+' · Reorder level '+a.reorder_level;qty.textContent=a.available_quantity+' available';btn.type='button';btn.className='inv-adjust-btn';btn.textContent='Acknowledge';btn.dataset.invAckAlert=a.id;meta.append(title,sub);row.append(meta,qty,btn);alerts.append(row)});
 const f=$('invForecastRows');f.replaceChildren();if(!data.forecast.length){const tr=document.createElement('tr');const td=document.createElement('td');td.colSpan=6;td.className='empty-state';td.textContent='No forecast records.';tr.append(td);f.append(tr)}
 data.forecast.forEach(x=>{const p=productFor(x.product_id),v=variantFor(x.variant_id),w=warehouseFor(x.warehouse_id),tr=document.createElement('tr');[(p.title||'Product')+(v.label?' · '+v.label:''),nameFor(x.owner_id),w.name||'Warehouse',x.quantity_available,Number(x.avg_daily_depletion||0).toFixed(2),x.estimated_days_remaining==null?'No trend yet':x.estimated_days_remaining+' days'].forEach(v=>cell(tr,v));f.append(tr)});
 const s=$('invSupplierRows');s.replaceChildren();if(!data.suppliers.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=7;td.className='empty-state';td.textContent='No supplier records.';tr.append(td);s.append(tr)}
 data.suppliers.forEach(x=>{const tr=document.createElement('tr');[x.supplier_name,nameFor(x.owner_id),x.purchase_order_count,x.completed_orders,x.units_ordered,x.units_received,Number(x.fulfillment_rate||0)+'%'].forEach(v=>cell(tr,v));s.append(tr)});
 const select=$('invCycleWarehouse'),old=select.value;select.replaceChildren();const first=document.createElement('option');first.value='';first.textContent='Select warehouse';select.append(first);warehouses.filter(w=>w.is_active).forEach(w=>{const o=document.createElement('option');o.value=w.id;o.textContent=w.name+' · '+nameFor(w.owner_id);select.append(o)});if(warehouses.some(w=>w.id===old))select.value=old;
}
async function load(){
 if(loading||!$('invReorderAlerts')||!db())return;loading=true;
 try{
  const d=db(),days=Number($('invReportPeriod')?.value||7),cutoff=new Date(Date.now()-days*86400000).toISOString();
  const [w,p,v,a,f,s,l]=await Promise.all([
   d.from('inventory_warehouses').select('*').order('created_at',{ascending:false}).limit(5000),
   d.from('products').select('id,vendor_id,title,sku,barcode,removed_at,seller_archived_at').limit(15000),
   d.from('product_variants').select('id,product_id,label').limit(15000),
   d.from('inventory_reorder_alerts').select('*').eq('status','open').order('created_at',{ascending:false}).limit(1000),
   d.from('inventory_forecast_overview').select('*').order('estimated_days_remaining',{ascending:true,nullsFirst:false}).limit(10000),
   d.from('inventory_supplier_performance').select('*').order('fulfillment_rate',{ascending:true}).limit(3000),
   d.from('inventory_stock_ledger').select('quantity_delta,movement_type,created_at').gte('created_at',cutoff).limit(20000)
  ]);
  for(const q of [w,p,v,a,f,s,l])if(q.error)throw q.error;
  warehouses=w.data||[];products=p.data||[];variants=v.data||[];
  const owners=[...new Set([...products.map(x=>x.vendor_id),...(s.data||[]).map(x=>x.owner_id)].filter(Boolean))];profiles.clear();stores.clear();
  for(let i=0;i<owners.length;i+=300){const ids=owners.slice(i,i+300),[pr,sr]=await Promise.all([d.from('profiles').select('id,full_name,email').in('id',ids),d.from('stores').select('owner_id,store_name').in('owner_id',ids)]);if(pr.error)throw pr.error;if(sr.error)throw sr.error;(pr.data||[]).forEach(x=>profiles.set(String(x.id),x));(sr.data||[]).forEach(x=>stores.set(String(x.owner_id),x))}
  render({alerts:a.data||[],forecast:f.data||[],suppliers:s.data||[]});const net=(l.data||[]).reduce((n,x)=>n+Number(x.quantity_delta||0),0);$('invReportSummary').textContent=(l.data||[]).length+' movements · '+(net>0?'+':'')+net+' net units · '+$('invReportPeriod').selectedOptions[0].textContent;loaded=true;
 }catch(e){console.error('[ZUNE inventory automation]',e);notice('Inventory automation could not load: '+(e.message||e),true)}finally{loading=false}
}
async function ack(id){const {error}=await db().rpc('inventory_acknowledge_alert',{p_alert_id:id});if(error)throw error;await load();notice('Low-stock alert acknowledged.')}
async function startCount(){
 const warehouseId=$('invCycleWarehouse').value;if(!warehouseId)throw new Error('Select a warehouse first.');
 const {data,error}=await db().rpc('inventory_start_cycle_count',{p_warehouse_id:warehouseId,p_notes:'Admin global inventory cycle count'});if(error)throw error;cycleId=data;
 const {data:items,error:itemError}=await db().from('inventory_cycle_count_items').select('*').eq('cycle_count_id',cycleId);if(itemError)throw itemError;
 const box=$('invCycleWorkspace');box.replaceChildren();box.hidden=false;const h=document.createElement('h4');h.textContent='Physical stock count · '+items.length+' records';box.append(h);
 items.forEach(item=>{const row=document.createElement('label'),meta=document.createElement('span'),title=document.createElement('strong'),sub=document.createElement('small'),input=document.createElement('input'),p=productFor(item.product_id),v=variantFor(item.variant_id);row.className='inv-cycle-item';title.textContent=(p.title||'Product')+(v.label?' · '+v.label:'');sub.textContent='System quantity: '+item.expected_quantity;input.type='number';input.min='0';input.step='1';input.required=true;input.value=item.expected_quantity;input.dataset.cycleItem=item.id;meta.append(title,sub);row.append(meta,input);box.append(row)});
 const btn=document.createElement('button');btn.type='button';btn.className='primary-btn';btn.textContent='Save counts & reconcile';btn.addEventListener('click',finishCount);box.append(btn);
}
async function finishCount(){
 const d=db(),inputs=[...$('invCycleWorkspace').querySelectorAll('[data-cycle-item]')],{data:{user}}=await d.auth.getUser();
 for(const input of inputs){const quantity=Number(input.value);if(!Number.isSafeInteger(quantity)||quantity<0)throw new Error('Enter valid counted quantities.');const {error}=await d.from('inventory_cycle_count_items').update({counted_quantity:quantity,counted_by:user.id,counted_at:new Date().toISOString(),reason:'Admin physical cycle count'}).eq('id',input.dataset.cycleItem);if(error)throw error}
 const {data,error}=await d.rpc('inventory_complete_cycle_count',{p_cycle_count_id:cycleId});if(error)throw error;cycleId=null;$('invCycleWorkspace').hidden=true;await load();notice('Cycle count completed. '+data.adjusted_items+' stock records reconciled.');
}
async function exportReport(){
 const button=$('invReportExport');if(button){button.disabled=true;button.textContent='Preparing Excel…'}
 try{
  const days=Number($('invReportPeriod').value),cutoff=new Date(Date.now()-days*86400000).toISOString();
  const {data,error}=await db().from('inventory_stock_ledger').select('created_at,movement_type,quantity_delta,quantity_before,quantity_after,reason,owner_id,product_id,warehouse_id').gte('created_at',cutoff).order('created_at',{ascending:false}).limit(30000);
  if(error)throw error;
  const rows=[['Date','Movement','Delta','Before','After','Reason','Seller ID','Product ID','Warehouse ID'],...(data||[]).map(x=>[x.created_at,x.movement_type,x.quantity_delta,x.quantity_before,x.quantity_after,x.reason,x.owner_id,x.product_id,x.warehouse_id])];
  await window.ZUNE_ACTIONS.downloadXlsx('zune-global-inventory-'+days+'-day-report-'+new Date().toISOString().slice(0,10),rows);
  notice('Inventory Excel report downloaded.');
 }catch(e){notice(e.message,true)}finally{if(button){button.disabled=false;button.textContent='↓ Export Excel'}}
}
function init(){if(!$('invReorderAlerts'))return;$('invAutomationRefresh')?.addEventListener('click',()=>load());$('invReorderAlerts')?.addEventListener('click',e=>{const b=e.target.closest('[data-inv-ack-alert]');if(b)ack(b.dataset.invAckAlert).catch(x=>notice(x.message,true))});$('invStartCycle')?.addEventListener('click',()=>startCount().catch(e=>notice(e.message,true)));$('invReportPeriod')?.addEventListener('change',()=>load());$('invReportExport')?.addEventListener('click',exportReport);if(location.hash==='#inventory'||document.querySelector('#inventoryPage.active'))load()}
document.addEventListener('DOMContentLoaded',init);document.addEventListener('zune:page-changed',e=>{if(e.detail?.page==='inventory')load()});document.addEventListener('zune:admin-refresh',()=>{if(window.ZUNE_ROUTER?.current==='inventory')load()});
})();