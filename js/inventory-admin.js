(() => {
'use strict';
const $=id=>document.getElementById(id),core=()=>window.ZUNE_CORE,ui=()=>window.ZUNE_LAYOUT;
let products=[],variants=[],warehouses=[],balances=[],ledger=[],suppliers=[],purchaseOrders=[],profiles=new Map(),stores=new Map(),busy=false,loading=false;
const money=n=>'TSh '+Number(n||0).toLocaleString('en-US',{maximumFractionDigits:0}),state=n=>Number(n)<=0?'out':Number(n)<=5?'low':'healthy';
const esc=v=>ui().esc(v??''),active=p=>!p.removed_at&&!p.seller_archived_at;
function seller(p){return profiles.get(String(p.vendor_id))||{}}
function store(p){return stores.get(String(p.vendor_id))||{}}
function sellerName(p){const s=seller(p),d=store(p);return d.store_name||s.full_name||s.email||'Seller'}
function product(b){return products.find(p=>p.id===b.product_id)||{}}
function variant(b){return variants.find(v=>v.id===b.variant_id)||null}
function warehouse(id){return warehouses.find(w=>w.id===id)||{}}
function rows(){return balances.filter(b=>active(product(b))).map(b=>({...b,product:product(b),variant:variant(b),warehouse:warehouse(b.warehouse_id)}))}
function alert(message,error=false){const el=$('inventoryAdminAlert');if(!el)return;el.textContent=message;el.className='inventory-admin-alert show '+(error?'error':'success')}
function metrics(){
 const r=rows(),units=r.reduce((n,b)=>n+Number(b.quantity_on_hand||0),0),reserved=r.reduce((n,b)=>n+Number(b.quantity_reserved||0),0),low=r.filter(b=>b.quantity_available>0&&b.quantity_available<=b.reorder_level).length,out=r.filter(b=>b.quantity_available<=0).length,value=r.reduce((n,b)=>n+Number(b.quantity_on_hand||0)*Number(b.variant?.price??b.product.price??0),0);
 $('invTotalProducts').textContent=products.filter(active).length.toLocaleString();$('invTotalUnits').textContent=units.toLocaleString();$('invStockValue').textContent=money(value);$('invLowStock').textContent=low.toLocaleString();$('invOutOfStock').textContent=out.toLocaleString();
 $('invWarehouseSummary').textContent=warehouses.length+' warehouses across '+new Set(warehouses.map(w=>w.store_id)).size+' stores. '+reserved+' units are reserved.';
 $('invProcurementSummary').textContent=suppliers.length+' suppliers · '+purchaseOrders.length+' purchase orders ('+purchaseOrders.filter(p=>['submitted','partially_received'].includes(p.status)).length+' awaiting receipt).';
}
function sellerOptions(){const select=$('invSellerFilter'),selected=select.value,opts=[...new Map(products.map(p=>[String(p.vendor_id),{id:String(p.vendor_id),name:sellerName(p)}])).values()].sort((a,b)=>a.name.localeCompare(b.name));select.replaceChildren();const all=document.createElement('option');all.value='all';all.textContent='All sellers';select.append(all);opts.forEach(x=>{const o=document.createElement('option');o.value=x.id;o.textContent=x.name;select.append(o)});select.value=opts.some(x=>x.id===selected)?selected:'all'}
function warehouseOptions(){const select=$('invWarehouseFilter'),selected=select.value;select.replaceChildren();const all=document.createElement('option');all.value='all';all.textContent='All warehouses';select.append(all);warehouses.forEach(w=>{const o=document.createElement('option');o.value=w.id;o.textContent=w.name+' · '+sellerName({vendor_id:w.owner_id});select.append(o)});select.value=warehouses.some(w=>w.id===selected)?selected:'all'}
function filteredRows(){
 const q=$('invSearch')?.value.trim().toLowerCase()||'',filter=$('invStockFilter')?.value||'all',sellerId=$('invSellerFilter')?.value||'all',warehouseId=$('invWarehouseFilter')?.value||'all';
 return rows().filter(b=>{const p=b.product,v=b.variant,w=b.warehouse,st=state(b.quantity_available);return(filter==='all'||filter===st)&&(sellerId==='all'||String(b.owner_id)===sellerId)&&(warehouseId==='all'||b.warehouse_id===warehouseId)&&(!q||[p.title,p.category,p.sku,p.barcode,v?.label,v?.sku,v?.barcode,b.owner_id,sellerName(p),seller(p).email,store(p).store_name,w.name,w.warehouse_code].some(x=>String(x||'').toLowerCase().includes(q)))});
}
function render(){
 const list=filteredRows();
 const body=$('invRows');body.replaceChildren();$('invResultCount').textContent='Showing '+list.length+' of '+rows().length+' stock records';
 if(!list.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=9;td.className='empty-state';td.textContent='No inventory records match these filters.';tr.append(td);body.append(tr);return}
 list.forEach(b=>{const p=b.product,v=b.variant,w=b.warehouse,tr=document.createElement('tr'),productCell=document.createElement('td'),wrap=document.createElement('div');wrap.className='inv-product-cell';const img=document.createElement(p.image_url?'img':'span');img.className='inv-thumb'+(p.image_url?'':' inv-thumb-empty');if(p.image_url){img.src=p.image_url;img.alt='';img.loading='lazy'}else img.textContent='▦';const info=document.createElement('div'),name=document.createElement('strong'),sub=document.createElement('small');name.textContent=(p.title||'Untitled product')+(v?' · '+v.label:'');sub.textContent=v?.sku||p.sku||v?.barcode||p.barcode||p.category||'No SKU';info.append(name,sub);wrap.append(img,info);productCell.append(wrap);tr.append(productCell);
 const sellerCell=document.createElement('td'),sName=document.createElement('strong'),sEmail=document.createElement('small');sName.textContent=sellerName(p);sEmail.textContent=seller(p).email||String(p.vendor_id);sellerCell.append(sName,sEmail);tr.append(sellerCell);
 const wh=document.createElement('td');wh.textContent=w.name||'Warehouse';tr.append(wh);
 for(const val of [money(v?.price??p.price),Number(b.quantity_on_hand).toLocaleString(),Number(b.quantity_reserved).toLocaleString(),Number(b.quantity_available).toLocaleString()]){const td=document.createElement('td');td.textContent=val;tr.append(td)}
 const status=document.createElement('td'),pill=document.createElement('span'),st=state(b.quantity_available);pill.className='inv-state '+st;pill.textContent=st==='out'?'Out of stock':st==='low'?'Low stock':'Healthy';status.append(pill);tr.append(status);
 const action=document.createElement('td'),adjust=document.createElement('button'),transfer=document.createElement('button');adjust.type=transfer.type='button';adjust.className='inv-adjust-btn';transfer.className='inv-adjust-btn';adjust.dataset.invAdjust=b.id;transfer.dataset.invTransfer=b.id;adjust.textContent='Adjust';transfer.textContent='Transfer';transfer.style.marginLeft='5px';action.append(adjust,transfer);tr.append(action);body.append(tr)});
 metrics();
}
function renderLedger(){
 const body=$('invLedgerRows');body.replaceChildren();if(!ledger.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=8;td.className='empty-state';td.textContent='No stock movement history.';tr.append(td);body.append(tr);return}
 ledger.forEach(x=>{const p=products.find(p=>p.id===x.product_id)||{},w=warehouse(x.warehouse_id),tr=document.createElement('tr');const values=[new Date(x.created_at).toLocaleString(),p.title||'Product',sellerName(p),w.name||'Warehouse',x.movement_type.replaceAll('_',' '),(x.quantity_delta>0?'+':'')+x.quantity_delta,x.quantity_before+' → '+x.quantity_after,x.reason];values.forEach(v=>{const td=document.createElement('td');td.textContent=v;tr.append(td)});body.append(tr)});
}
async function load(){
 if(loading)return;loading=true;const btn=$('inventoryRefresh');if(btn){btn.disabled=true;btn.textContent='Loading…'}
 try{
  if(window.ZUNE_AUTH_READY){const profile=await window.ZUNE_AUTH_READY;if(!profile)throw new Error('Admin session is not verified.')}
  const db=core().db(),queries=await Promise.all([
   db.from('products').select('id,vendor_id,title,category,price,stock_quantity,image_url,sku,barcode,removed_at,seller_archived_at').order('created_at',{ascending:false}).limit(10000),
   db.from('product_variants').select('id,product_id,label,sku,barcode,price,stock_quantity,is_active').limit(10000),
   db.from('inventory_warehouses').select('*').order('created_at',{ascending:false}).limit(5000),
   db.from('inventory_stock_overview').select('*').limit(20000),
   db.from('inventory_stock_ledger').select('*').order('created_at',{ascending:false}).limit(150),
   db.from('inventory_suppliers').select('id,owner_id,store_id,supplier_name').limit(5000),
   db.from('inventory_purchase_orders').select('id,owner_id,store_id,status,po_number,supplier_id,warehouse_id').order('created_at',{ascending:false}).limit(5000)
  ]);
  for(const q of queries)if(q.error)throw q.error;
  products=queries[0].data||[];variants=queries[1].data||[];warehouses=queries[2].data||[];balances=queries[3].data||[];ledger=queries[4].data||[];suppliers=queries[5].data||[];purchaseOrders=queries[6].data||[];
  const ids=[...new Set(products.map(p=>p.vendor_id).filter(Boolean))];profiles.clear();stores.clear();
  for(let i=0;i<ids.length;i+=300){const batch=ids.slice(i,i+300),[pr,sr]=await Promise.all([db.from('profiles').select('id,full_name,email').in('id',batch),db.from('stores').select('owner_id,store_name').in('owner_id',batch)]);if(pr.error)throw pr.error;if(sr.error)throw sr.error;(pr.data||[]).forEach(x=>profiles.set(String(x.id),x));(sr.data||[]).forEach(x=>stores.set(String(x.owner_id),x))}
  sellerOptions();warehouseOptions();render();renderLedger();
 }catch(error){console.error('[ZUNE admin inventory]',error);alert('Inventory could not be loaded: '+(error.message||error),true);$('invRows').innerHTML='<tr><td colspan="9" class="empty-state">Inventory data could not be loaded.</td></tr>'}
 finally{loading=false;if(btn){btn.disabled=false;btn.textContent='↻ Refresh'}}
}
function openAdjust(id){
 const b=balances.find(x=>x.id===id);if(!b)return;const p=products.find(x=>x.id===b.product_id)||{},v=variants.find(x=>x.id===b.variant_id),back=document.createElement('div');back.className='inv-modal-backdrop';back.id='invAdjustModal';const form=document.createElement('form');form.className='inv-modal';
 form.innerHTML='<h3>Adjust marketplace stock</h3><p><b>'+esc(p.title||'Product')+(v?' · '+esc(v.label):'')+'</b><br>'+esc(sellerName(p))+' · '+esc(warehouse(b.warehouse_id).name)+'<br>On hand: '+b.quantity_on_hand+' · Reserved: '+b.quantity_reserved+' · Available: '+b.quantity_available+'</p><label for="invAdjustType">Adjustment type</label><select id="invAdjustType"><option value="add">Add units</option><option value="remove">Remove units</option><option value="set">Set exact quantity</option><option value="reserve">Reserve units</option><option value="release">Release reservation</option></select><label for="invAdjustQty">Quantity</label><input id="invAdjustQty" type="number" min="0" step="1" required><label for="invAdjustReason">Reason (required)</label><textarea id="invAdjustReason" minlength="5" maxlength="500" rows="3" required></textarea><div class="inv-modal-actions"><button type="button" class="secondary-btn" data-inv-close>Cancel</button><button type="submit" class="primary-btn">Confirm adjustment</button></div>';back.append(form);document.body.append(back);
 const close=()=>back.remove();back.addEventListener('click',e=>{if(e.target===back||e.target.closest('[data-inv-close]'))close()});
 form.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const amount=Number($('invAdjustQty').value),type=$('invAdjustType').value,reason=$('invAdjustReason').value.trim();if(!Number.isSafeInteger(amount)||amount<=0||reason.length<5){ui().toast('Enter a positive quantity and a reason.','warning');return}busy=true;const submit=form.querySelector('[type="submit"]');submit.disabled=true;
 try{let result;if(type==='reserve'||type==='release'){const r=await core().db().rpc('inventory_reserve_stock',{p_balance_id:id,p_quantity:amount,p_reason:reason,p_release:type==='release'});if(r.error)throw r.error;result=r.data}else{const current=Number(b.quantity_on_hand),next=type==='add'?current+amount:type==='remove'?current-amount:amount,delta=next-current;if(!delta){close();return}const r=await core().db().rpc('inventory_adjust_stock',{p_balance_id:id,p_delta:delta,p_reason:reason,p_reference_type:'admin_adjustment',p_reference_id:null});if(r.error)throw r.error;result=r.data}
  const audit=await core().audit('inventory_stock_adjusted','inventory_stock_balance',id,reason,{previous_stock:b.quantity_on_hand,new_stock:result.quantity_on_hand,reserved_stock:result.quantity_reserved,product_id:b.product_id,warehouse_id:b.warehouse_id,actor_role:'admin'});close();await load();alert(audit.ok?'Stock adjustment recorded in the inventory ledger and Admin Activity Logs.':'Stock saved to the inventory ledger; Admin Activity Logs could not be updated.',!audit.ok);
 }catch(error){console.error(error);ui().toast(error.message||'Stock adjustment failed.','error');submit.disabled=false}finally{busy=false}});
}
function openTransfer(id){
 const b=balances.find(x=>x.id===id);if(!b)return;const destinations=warehouses.filter(w=>w.store_id===b.store_id&&w.id!==b.warehouse_id&&w.is_active),back=document.createElement('div');back.className='inv-modal-backdrop';const form=document.createElement('form');form.className='inv-modal';const opts=destinations.map(w=>'<option value="'+esc(w.id)+'">'+esc(w.name)+'</option>').join('');
 form.innerHTML='<h3>Transfer stock between warehouses</h3><p>'+esc((products.find(p=>p.id===b.product_id)||{}).title||'Product')+' · Available: '+b.quantity_available+'</p><label>Destination warehouse</label><select id="invDestWarehouse" required>'+opts+'</select><label>Quantity</label><input id="invTransferQty" type="number" min="1" max="'+b.quantity_available+'" required><label>Reason</label><textarea id="invTransferReason" minlength="5" required rows="2"></textarea><div class="inv-modal-actions"><button type="button" class="secondary-btn" data-inv-close>Cancel</button><button type="submit" class="primary-btn">Transfer</button></div>';back.append(form);document.body.append(back);const close=()=>back.remove();back.addEventListener('click',e=>{if(e.target===back||e.target.closest('[data-inv-close]'))close()});form.addEventListener('submit',async e=>{e.preventDefault();const qty=Number($('invTransferQty').value);if(!Number.isSafeInteger(qty)||qty<1||qty>b.quantity_available)return;const r=await core().db().rpc('inventory_transfer_stock',{p_from_balance_id:id,p_to_warehouse_id:$('invDestWarehouse').value,p_quantity:qty,p_reason:$('invTransferReason').value.trim()});if(r.error){ui().toast(r.error.message,'error');return}close();await load();alert('Stock transfer recorded in the movement ledger.')});
}
let excelLoader=null;
function loadExcelJS(){
 if(window.ExcelJS)return Promise.resolve(window.ExcelJS);
 if(excelLoader)return excelLoader;
 excelLoader=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';script.async=true;script.onload=()=>window.ExcelJS?resolve(window.ExcelJS):reject(new Error('Excel library haikupatikana.'));script.onerror=()=>reject(new Error('Imeshindikana kupakia Excel exporter. Angalia internet kisha ujaribu tena.'));document.head.appendChild(script)});
 return excelLoader;
}
function inventoryChart(data){
 const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=390;const ctx=canvas.getContext('2d');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,1200,390);ctx.fillStyle='#173b30';ctx.font='bold 30px Arial';ctx.fillText('GLOBAL INVENTORY HEALTH',44,52);
 const values=[['Healthy stock',data.healthy],['Low stock',data.low],['Out of stock',data.out]],max=Math.max(1,...values.map(x=>x[1]));
 values.forEach((x,i)=>{const y=120+i*78;ctx.fillStyle='#41574d';ctx.font='20px Arial';ctx.fillText(x[0],48,y+22);ctx.fillStyle='#edf2ee';ctx.fillRect(280,y,700,28);ctx.fillStyle=i===0?'#1B8F5B':i===1?'#D9A441':'#D65B5B';ctx.fillRect(280,y,700*x[1]/max,28);ctx.fillStyle='#173b30';ctx.font='bold 20px Arial';ctx.fillText(Number(x[1]).toLocaleString(),1010,y+22)});
 return canvas.toDataURL('image/png');
}
async function exportExcel(){
 const button=$('invExport');if(busy)return;
 if(button){button.disabled=true;button.textContent='Preparing Excel…'}
 try{
  const ExcelJS=await loadExcelJS(),all=rows(),list=filteredRows();
  const totalUnits=all.reduce((n,b)=>n+Number(b.quantity_on_hand||0),0),reserved=all.reduce((n,b)=>n+Number(b.quantity_reserved||0),0);
  const stockValue=all.reduce((n,b)=>n+Number(b.quantity_on_hand||0)*Number(b.variant?.price??b.product.price??0),0);
  const low=all.filter(b=>Number(b.quantity_available)>0&&Number(b.quantity_available)<=Number(b.reorder_level||5)).length;
  const out=all.filter(b=>Number(b.quantity_available)<=0).length,healthy=all.length-low-out;
  const workbook=new ExcelJS.Workbook();workbook.creator='ZUNE Premium Admin';workbook.company='ZUNE';workbook.title='ZUNE Global Inventory Report';workbook.subject='Enterprise inventory and stock movement report';workbook.created=new Date();
  const navy='12372C',green='1B8F5B',gold='D9B66C',pale='EEF4F0',muted='64776E',white='FFFFFF';
  const summary=workbook.addWorksheet('Executive Summary',{views:[{state:'frozen',ySplit:4}]});
  summary.columns=[{width:30},{width:22},{width:4},{width:30},{width:22},{width:4},{width:28},{width:20}];
  summary.mergeCells('A1:H2');const title=summary.getCell('A1');title.value='ZUNE | GLOBAL INVENTORY REPORT';title.fill={type:'pattern',pattern:'solid',fgColor:{argb:navy}};title.font={name:'Aptos Display',size:20,bold:true,color:{argb:white}};title.alignment={vertical:'middle',indent:1};summary.getRow(1).height=28;summary.getRow(2).height=18;
  summary.mergeCells('A3:H3');summary.getCell('A3').value='Generated: '+new Date().toLocaleString('en-GB')+' | Scope: '+list.length+' visible stock records';summary.getCell('A3').font={name:'Aptos',size:10,color:{argb:muted},italic:true};summary.getCell('A3').alignment={indent:1};
  const kpis=[['ACTIVE PRODUCTS',products.filter(active).length],['TOTAL UNITS',totalUnits],['STOCK VALUE (TZS)',stockValue],['LOW STOCK',low],['OUT OF STOCK',out],['WAREHOUSES',warehouses.length]];
  const slots=[['A5','B5','A6:B7'],['D5','E5','D6:E7'],['G5','H5','G6:H7'],['A9','B9','A10:B11'],['D9','E9','D10:E11'],['G9','H9','G10:H11']];
  kpis.forEach((k,i)=>{const [lc,vc,merge]=slots[i];summary.mergeCells(merge);const l=summary.getCell(lc);l.value=k[0];l.font={name:'Aptos',size:9,bold:true,color:{argb:muted}};l.fill={type:'pattern',pattern:'solid',fgColor:{argb:pale}};l.alignment={horizontal:'center',vertical:'middle'};const v=summary.getCell(vc);v.value=k[1];v.numFmt=i===2?'"TSh" #,##0':'#,##0';v.font={name:'Aptos Display',size:20,bold:true,color:{argb:navy}};v.fill={type:'pattern',pattern:'solid',fgColor:{argb:pale}};v.alignment={horizontal:'center',vertical:'middle'}});
  summary.mergeCells('A13:H13');summary.getCell('A13').value='STOCK HEALTH OVERVIEW';summary.getCell('A13').font={name:'Aptos',bold:true,size:11,color:{argb:white}};summary.getCell('A13').fill={type:'pattern',pattern:'solid',fgColor:{argb:green}};summary.getCell('A13').alignment={indent:1,vertical:'middle'};summary.getRow(13).height=24;
  const imageId=workbook.addImage({base64:inventoryChart({healthy,low,out}),extension:'png'});summary.addImage(imageId,'A14:H27');
  summary.mergeCells('A29:H30');summary.getCell('A29').value='Stock value is an estimate calculated from on-hand quantity × the current product/variant price. Export includes current stock data, the available movement history, and procurement records loaded by Admin.';summary.getCell('A29').alignment={wrapText:true,vertical:'middle'};summary.getCell('A29').font={name:'Aptos',size:10,color:{argb:muted},italic:true};summary.getCell('A29').fill={type:'pattern',pattern:'solid',fgColor:{argb:pale}};
  const register=workbook.addWorksheet('Stock Register',{views:[{state:'frozen',ySplit:1}]});
  register.columns=[{header:'Product',key:'product',width:34},{header:'Variant',key:'variant',width:22},{header:'SKU',key:'sku',width:20},{header:'Barcode',key:'barcode',width:20},{header:'Seller',key:'seller',width:28},{header:'Seller Email',key:'email',width:30},{header:'Warehouse',key:'warehouse',width:25},{header:'Unit Price (TZS)',key:'price',width:18},{header:'On Hand',key:'onhand',width:14},{header:'Reserved',key:'reserved',width:14},{header:'Available',key:'available',width:14},{header:'Reorder Level',key:'reorder',width:16},{header:'Stock Status',key:'status',width:18}];
  register.addRows(list.map(b=>({product:b.product.title||'Untitled product',variant:b.variant?.label||'',sku:b.variant?.sku||b.product.sku||'',barcode:b.variant?.barcode||b.product.barcode||'',seller:sellerName(b.product),email:seller(b.product).email||'',warehouse:b.warehouse.name||'Warehouse',price:Number(b.variant?.price??b.product.price??0),onhand:Number(b.quantity_on_hand||0),reserved:Number(b.quantity_reserved||0),available:Number(b.quantity_available||0),reorder:Number(b.reorder_level||0),status:state(b.quantity_available)==='out'?'Out of stock':state(b.quantity_available)==='low'?'Low stock':'Healthy'})));
  const styleSheet=ws=>{const h=ws.getRow(1);h.height=30;h.eachCell(cell=>{cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:navy}};cell.font={name:'Aptos',bold:true,color:{argb:white},size:10};cell.alignment={vertical:'middle',wrapText:true};});ws.autoFilter={from:'A1',to:ws.getRow(1).cellCount?ws.getRow(1).getCell(ws.getRow(1).cellCount).address:'A1'};ws.eachRow((row,i)=>{if(i>1){row.height=22;row.eachCell(cell=>{cell.font={name:'Aptos',size:10,color:{argb:'24382F'}};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:i%2===0?'F3F7F4':'FFFFFF'}};cell.border={bottom:{style:'hair',color:{argb:'DCE6DF'}}};});}});};
  styleSheet(register);['H'].forEach(col=>register.getColumn(col).numFmt='"TSh" #,##0.00');['H','I','J','K','L'].forEach(col=>register.getColumn(col).alignment={horizontal:'right'});
  const movements=workbook.addWorksheet('Stock Movements',{views:[{state:'frozen',ySplit:1}]});
  movements.columns=[{header:'Date & Time',key:'date',width:24},{header:'Product',key:'product',width:34},{header:'Seller',key:'seller',width:28},{header:'Warehouse',key:'warehouse',width:24},{header:'Movement Type',key:'type',width:22},{header:'Quantity Change',key:'delta',width:18},{header:'Before',key:'before',width:14},{header:'After',key:'after',width:14},{header:'Reason',key:'reason',width:44}];
  movements.addRows(ledger.map(x=>({date:x.created_at?new Date(x.created_at):null,product:(products.find(p=>p.id===x.product_id)||{}).title||'Product',seller:sellerName(products.find(p=>p.id===x.product_id)||{}),warehouse:warehouse(x.warehouse_id).name||'Warehouse',type:String(x.movement_type||'').replaceAll('_',' '),delta:Number(x.quantity_delta||0),before:Number(x.quantity_before||0),after:Number(x.quantity_after||0),reason:x.reason||''})));
  styleSheet(movements);movements.getColumn('date').numFmt='dd mmm yyyy hh:mm';
  const procurement=workbook.addWorksheet('Procurement',{views:[{state:'frozen',ySplit:1}]});
  procurement.columns=[{header:'Record Type',key:'recordType',width:20},{header:'Reference',key:'reference',width:24},{header:'Seller',key:'seller',width:28},{header:'Supplier',key:'supplier',width:30},{header:'Status',key:'status',width:22},{header:'Warehouse',key:'warehouse',width:25}];
  procurement.addRows([...suppliers.map(s=>({recordType:'Supplier',reference:s.id,seller:sellerName({vendor_id:s.owner_id}),supplier:s.supplier_name||'',status:'Active record',warehouse:''})),...purchaseOrders.map(p=>({recordType:'Purchase Order',reference:p.po_number||p.id,seller:sellerName({vendor_id:p.owner_id}),supplier:(suppliers.find(s=>s.id===p.supplier_id)||{}).supplier_name||'',status:p.status||'',warehouse:warehouse(p.warehouse_id).name||''}))]);
  styleSheet(procurement);
  const buffer=await workbook.xlsx.writeBuffer(),blob=new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='ZUNE-Global-Inventory-'+new Date().toISOString().slice(0,10)+'.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  ui().toast('Excel inventory report imetengenezwa kwa mafanikio.','success');
 }catch(error){console.error('[ZUNE Excel export]',error);ui().toast(error.message||'Excel export failed.','error')}
 finally{if(button){button.disabled=false;button.textContent='↓ Export Excel (.xlsx)'}}
}

document.addEventListener('DOMContentLoaded',()=>{$('inventoryRefresh')?.addEventListener('click',load);$('invLedgerRefresh')?.addEventListener('click',load);$('invSearch')?.addEventListener('input',render);$('invStockFilter')?.addEventListener('change',render);$('invSellerFilter')?.addEventListener('change',render);$('invWarehouseFilter')?.addEventListener('change',render);$('invExport')?.addEventListener('click',exportCsv);$('invRows')?.addEventListener('click',e=>{const a=e.target.closest('[data-inv-adjust]'),t=e.target.closest('[data-inv-transfer]');if(a)openAdjust(a.dataset.invAdjust);if(t)openTransfer(t.dataset.invTransfer)});if($('invExport'))$('invExport').textContent='↓ Export Excel (.xlsx)';if(location.hash==='#inventory')load()});
document.addEventListener('zune:page-changed',e=>{if(e.detail?.page==='inventory')load()});document.addEventListener('zune:admin-refresh',()=>{if(window.ZUNE_ROUTER?.current==='inventory')load()});
})();