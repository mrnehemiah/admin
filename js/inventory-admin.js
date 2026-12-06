(() => {
'use strict';
const $=id=>document.getElementById(id),core=()=>window.ZUNE_CORE,ui=()=>window.ZUNE_LAYOUT;
let products=[],profiles=new Map(),stores=new Map(),busy=false,loading=false;
const esc=v=>ui().esc(v??''),money=n=>'TSh '+Number(n||0).toLocaleString('en-US',{maximumFractionDigits:0});
const state=n=>Number(n)<=0?'out':Number(n)<=5?'low':'healthy';
const active=p=>!p.removed_at&&!p.seller_archived_at;
function alert(message,error=false){const el=$('inventoryAdminAlert');if(!el)return;el.textContent=message;el.className='inventory-admin-alert show '+(error?'error':'success')}
function seller(p){return profiles.get(String(p.vendor_id))||{}}
function store(p){return stores.get(String(p.vendor_id))||{}}
function sellerName(p){const s=seller(p),d=store(p);return d.store_name||s.full_name||s.email||'Seller'}
function render(){
 const query=($('invSearch')?.value||'').trim().toLowerCase(),filter=$('invStockFilter')?.value||'all',sellerFilter=$('invSellerFilter')?.value||'all';
 const list=products.filter(p=>(filter==='all'||state(p.stock_quantity)===filter)&&(sellerFilter==='all'||String(p.vendor_id)===sellerFilter)&&(!query||[p.title,p.category,p.vendor_id,p.id,sellerName(p),seller(p).email,store(p).store_name].some(v=>String(v||'').toLowerCase().includes(query))));
 const body=$('invRows');if(!body)return;body.replaceChildren();
 $('invResultCount').textContent='Showing '+list.length+' of '+products.length+' products';
 if(!list.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=7;td.className='empty-state';td.textContent='No inventory records match these filters.';tr.append(td);body.append(tr);return}
 list.forEach(p=>{
  const tr=document.createElement('tr'),product=document.createElement('td'),wrap=document.createElement('div');wrap.className='inv-product-cell';
  const img=document.createElement(p.image_url?'img':'span');img.className='inv-thumb'+(p.image_url?'':' inv-thumb-empty');if(p.image_url){img.src=p.image_url;img.alt='';img.loading='lazy'}else img.textContent='▦';
  const info=document.createElement('div'),title=document.createElement('strong'),sub=document.createElement('small');title.textContent=p.title||'Untitled product';sub.textContent=p.category||'Uncategorized';info.append(title,sub);wrap.append(img,info);product.append(wrap);tr.append(product);
  const sellerCell=document.createElement('td'),sellerStrong=document.createElement('strong'),sellerSmall=document.createElement('small');sellerStrong.textContent=sellerName(p);sellerSmall.textContent=seller(p).email||String(p.vendor_id||'');sellerCell.append(sellerStrong,sellerSmall);tr.append(sellerCell);
  for(const v of [money(p.price),Number(p.stock_quantity||0).toLocaleString(),money(Number(p.price||0)*Number(p.stock_quantity||0))]){const td=document.createElement('td');td.textContent=v;tr.append(td)}
  const status=document.createElement('td'),pill=document.createElement('span'),st=state(p.stock_quantity);pill.className='inv-state '+st;pill.textContent=st==='out'?'Out of stock':st==='low'?'Low stock':'Healthy';status.append(pill);tr.append(status);
  const action=document.createElement('td'),btn=document.createElement('button');btn.type='button';btn.className='inv-adjust-btn';btn.dataset.invAdjust=p.id;btn.textContent='Adjust stock';action.append(btn);tr.append(action);body.append(tr);
 });
}
function metrics(){
 const rows=products.filter(active),units=rows.reduce((n,p)=>n+Math.max(0,Number(p.stock_quantity)||0),0),low=rows.filter(p=>Number(p.stock_quantity)>0&&Number(p.stock_quantity)<=5).length,out=rows.filter(p=>Number(p.stock_quantity)<=0).length,value=rows.reduce((n,p)=>n+Math.max(0,Number(p.price)||0)*Math.max(0,Number(p.stock_quantity)||0),0);
 $('invTotalProducts').textContent=rows.length.toLocaleString();$('invTotalUnits').textContent=units.toLocaleString();$('invStockValue').textContent=money(value);$('invLowStock').textContent=low.toLocaleString();$('invOutOfStock').textContent=out.toLocaleString();
}
function sellerOptions(){
 const select=$('invSellerFilter'),selected=select.value,options=[...new Map(products.map(p=>[String(p.vendor_id),{id:String(p.vendor_id),name:sellerName(p)}])).values()].sort((a,b)=>a.name.localeCompare(b.name));
 select.replaceChildren();const all=document.createElement('option');all.value='all';all.textContent='All sellers';select.append(all);
 options.forEach(o=>{const opt=document.createElement('option');opt.value=o.id;opt.textContent=o.name;select.append(opt)});select.value=options.some(o=>o.id===selected)?selected:'all';
}
async function load(){
 if(loading)return;loading=true;const button=$('inventoryRefresh');if(button){button.disabled=true;button.textContent='Loading…'}
 try{
  if(window.ZUNE_AUTH_READY){const profile=await window.ZUNE_AUTH_READY;if(!profile)throw new Error('Admin session is not verified.')}
  const pageSize=1000;let from=0,all=[];for(let page=0;page<50;page++){const {data,error}=await core().db().from('products').select('*').order('created_at',{ascending:false}).range(from,from+pageSize-1);if(error)throw error;all=all.concat(data||[]);if(!data||data.length<pageSize)break;from+=pageSize}products=all;
  const ids=[...new Set(products.map(p=>p.vendor_id).filter(Boolean))];profiles.clear();stores.clear();
  for(let i=0;i<ids.length;i+=300){const batch=ids.slice(i,i+300);const [pr,sr]=await Promise.all([
   core().db().from('profiles').select('id,full_name,email').in('id',batch),
   core().db().from('stores').select('owner_id,store_name').in('owner_id',batch)
  ]);if(pr.error)throw pr.error;if(sr.error)throw sr.error;(pr.data||[]).forEach(x=>profiles.set(String(x.id),x));(sr.data||[]).forEach(x=>stores.set(String(x.owner_id),x))}
  metrics();sellerOptions();render();
 }catch(error){console.error('[ZUNE admin inventory]',error);alert('Inventory could not be loaded: '+(error.message||error),true);$('invRows').innerHTML='<tr><td colspan="7" class="empty-state">Inventory data could not be loaded.</td></tr>'}
 finally{loading=false;if(button){button.disabled=false;button.textContent='↻ Refresh'}}
}
function openAdjust(id){
 const p=products.find(x=>String(x.id)===String(id));if(!p)return;
 const backdrop=document.createElement('div');backdrop.className='inv-modal-backdrop';backdrop.id='invAdjustModal';
 const form=document.createElement('form');form.className='inv-modal';
 form.innerHTML='<h3>Adjust marketplace stock</h3><p><b>'+esc(p.title||'Product')+'</b><br>'+esc(sellerName(p))+' · Current stock: <b>'+Number(p.stock_quantity||0)+'</b></p><label for="invAdjustType">Adjustment type</label><select id="invAdjustType"><option value="add">Add units</option><option value="remove">Remove units</option><option value="set">Set exact quantity</option></select><label for="invAdjustQty">Quantity</label><input id="invAdjustQty" type="number" min="0" step="1" required inputmode="numeric"><label for="invAdjustReason">Reason (required)</label><textarea id="invAdjustReason" minlength="5" maxlength="500" rows="3" required placeholder="Explain why the global stock needs adjustment"></textarea><p>Admin adjustments are written to Admin Activity Logs after the stock update succeeds.</p><div class="inv-modal-actions"><button type="button" class="secondary-btn" data-inv-close>Cancel</button><button type="submit" class="primary-btn">Confirm adjustment</button></div>';
 backdrop.append(form);document.body.append(backdrop);
 const close=()=>backdrop.remove();backdrop.addEventListener('click',e=>{if(e.target===backdrop||e.target.closest('[data-inv-close]'))close()});
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;
  const amount=Number($('invAdjustQty').value),type=$('invAdjustType').value,reason=$('invAdjustReason').value.trim(),current=Number(p.stock_quantity)||0;
  if(!Number.isSafeInteger(amount)||amount<0||reason.length<5){ui().toast('Enter a valid quantity and a reason of at least 5 characters.','warning');return}
  const next=type==='add'?current+amount:type==='remove'?current-amount:amount;
  if(!Number.isSafeInteger(next)||next<0){ui().toast('Stock cannot be negative.','warning');return}
  if(next===current){close();return}
  busy=true;const submit=form.querySelector('[type="submit"]');submit.disabled=true;submit.textContent='Saving…';
  try{
   const {data,error}=await core().db().from('products').update({stock_quantity:next}).eq('id',p.id).eq('stock_quantity',current).select('id,stock_quantity').maybeSingle();
   if(error)throw error;if(!data)throw new Error('Stock changed since it was loaded. Refresh and retry.');
   const audit=await core().audit('inventory_stock_adjusted','product',p.id,reason,{product_name:p.title,previous_stock:current,new_stock:data.stock_quantity,adjustment_type:type,quantity:amount,seller_id:p.vendor_id});
   p.stock_quantity=data.stock_quantity;metrics();render();close();
   alert(audit.ok?'Stock updated and audit log recorded.':'Stock updated, but the audit log could not be saved. Please review Admin Activity Logs.',!audit.ok);
  }catch(error){console.error('[ZUNE inventory adjustment]',error);ui().toast(error.message||'Stock adjustment failed.','error');submit.disabled=false;submit.textContent='Confirm adjustment'}
  finally{busy=false}
 });
}
function exportCsv(){
 const rows=[['Product ID','Product','Seller ID','Seller / Store','Category','Price TZS','Stock quantity','Stock value TZS','Stock status'],...products.map(p=>[p.id,p.title,p.vendor_id,sellerName(p),p.category,p.price,p.stock_quantity,Number(p.price||0)*Number(p.stock_quantity||0),state(p.stock_quantity)])];
 const csv=rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n'),blob=new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='zune-global-inventory.csv';document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);
}
document.addEventListener('DOMContentLoaded',()=>{
 $('inventoryRefresh')?.addEventListener('click',load);$('invSearch')?.addEventListener('input',render);$('invStockFilter')?.addEventListener('change',render);$('invSellerFilter')?.addEventListener('change',render);$('invExport')?.addEventListener('click',exportCsv);
 $('invRows')?.addEventListener('click',e=>{const btn=e.target.closest('[data-inv-adjust]');if(btn)openAdjust(btn.dataset.invAdjust)});
 if(location.hash==='#inventory')load();
});
document.addEventListener('zune:page-changed',e=>{if(e.detail?.page==='inventory')load()});
document.addEventListener('zune:admin-refresh',()=>{if(window.ZUNE_ROUTER?.current==='inventory')load()});
})();