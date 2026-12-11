(() => {
'use strict';
const $=id=>document.getElementById(id), db=window.zuneSupabase;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>new Intl.NumberFormat('en-US').format(Number(n||0));
const money=n=>'TZS '+new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(Number(n||0));
function notice(msg,bad=false){$('notice').textContent=msg;$('notice').classList.toggle('bad',bad)}
async function load(){
 if(!db){notice('Supabase client haijapatikana. Hakuna data iliyopakiwa.',true);return}
 $('connection').textContent='Inathibitisha Admin…';
 const {data:{user},error:authErr}=await db.auth.getUser();
 if(authErr||!user){notice('Tafadhali ingia kupitia ZUNE Admin kwanza.',true);$('connection').textContent='Login inahitajika';return}
 const {data:profile,error:profileErr}=await db.from('profiles').select('role,full_name').eq('id',user.id).maybeSingle();
 if(profileErr||profile?.role!=='admin'){notice('Ruhusa imekataliwa. Ukurasa huu unapatikana kwa Admin pekee.',true);$('connection').textContent='Access denied';return}
 $('connection').textContent='Admin session verified';
 notice('Umeingia kama '+(profile.full_name||'Admin')+'. Takwimu zinaonyesha data halisi tu; sehemu zisizo na event zitaonyeshwa kama hazijarekodiwa.');
 const since=new Date(Date.now()-30*864e5).toISOString();
 const [events,ai,products,stores,embedded,pending]=await Promise.all([
  db.from('zune_search_events').select('query_text,search_surface,result_count,latency_ms,region,created_at').gte('created_at',since).order('created_at',{ascending:false}).limit(5000),
  db.from('ai_usage_logs').select('model,feature,input_tokens,output_tokens,estimated_cost,status,created_at').gte('created_at',since).order('created_at',{ascending:false}).limit(1000),
  db.from('products').select('id',{count:'exact',head:true}).is('removed_at',null),
  db.from('stores').select('id',{count:'exact',head:true}).eq('is_active',true),
  db.from('products').select('id',{count:'exact',head:true}).not('search_embedding','is',null).eq('moderation_status','approved').is('removed_at',null).is('seller_archived_at',null),
  db.from('products').select('id',{count:'exact',head:true}).is('search_embedding',null).eq('moderation_status','approved').is('removed_at',null).is('seller_archived_at',null)
 ]);
 if(events.error){notice('Search analytics haijasomwa: '+events.error.message+'. Hakuna takwimu za kubuni zitaonyeshwa.',true)}
 const rows=events.data||[], zeros=rows.filter(x=>Number(x.result_count)===0), lat=rows.filter(x=>x.latency_ms!==null&&Number.isFinite(Number(x.latency_ms)));
 $('searchCount').textContent=events.error?'—':num(rows.length);
 $('zeroCount').textContent=events.error?'—':num(zeros.length);
 $('latency').textContent=lat.length?Math.round(lat.reduce((a,x)=>a+Number(x.latency_ms),0)/lat.length)+' ms':'—';
 $('products').textContent=products.error?'—':num(products.count);
 $('stores').textContent=stores.error?'—':num(stores.count);
 $('embeddingCoverage').textContent=embedded.error?'—':num(embedded.count);
 $('embeddingPending').textContent=pending.error?'—':num(pending.count);
 const groups=new Map();rows.forEach(x=>{const k=x.query_text.trim().toLowerCase();if(k)groups.set(k,(groups.get(k)||0)+1)});
 const top=[...groups].sort((a,b)=>b[1]-a[1]).slice(0,8);
 $('trending').innerHTML=top.length?'<div class="ranklist">'+top.map(([q,n],i)=>'<div class="rank"><em>#'+(i+1)+'</em><b>'+esc(q)+'</b><small>'+num(n)+' searches</small></div>').join('')+'</div>':'<div class="empty">Hakuna search events zilizorekodiwa bado. Search client haijaanza kutuma telemetry.</div>';
 const nores=new Map();zeros.forEach(x=>nores.set(x.query_text,(nores.get(x.query_text)||0)+1));
 const misses=[...nores].sort((a,b)=>b[1]-a[1]).slice(0,6);
 $('unfulfilled').innerHTML=misses.length?'<div class="ranklist">'+misses.map(([q,n])=>'<div class="rank"><em>!</em><b>'+esc(q)+'</b><small>'+n+' no results</small></div>').join('')+'</div>':'<div class="empty">Hakuna zero-result searches zilizorekodiwa.</div>';
 const regions=new Map();rows.filter(x=>x.region).forEach(x=>regions.set(x.region,(regions.get(x.region)||0)+1));
 const regs=[...regions].sort((a,b)=>b[1]-a[1]).slice(0,6);
 $('regions').innerHTML=regs.length?'<div class="ranklist">'+regs.map(([q,n])=>'<div class="rank"><em>⌖</em><b>'+esc(q)+'</b><small>'+n+'</small></div>').join('')+'</div>':'<div class="empty">Hakuna eneo lililotumwa na Search events.</div>';
 const aiRows=ai.data||[],cost=aiRows.reduce((a,x)=>a+Number(x.estimated_cost||0),0);
 $('aiCalls').textContent=ai.error?'—':num(aiRows.length);$('aiCost').textContent=ai.error?'Gharama: haipatikani':'Gharama iliyorekodiwa: '+money(cost);
 const models=new Map();aiRows.forEach(x=>{const k=[x.model||'Unknown',x.feature||'Unknown',x.status||'unknown'].join('|');const v=models.get(k)||{calls:0,tokens:0,cost:0};v.calls++;v.tokens+=Number(x.input_tokens||0)+Number(x.output_tokens||0);v.cost+=Number(x.estimated_cost||0);models.set(k,v)});
 $('aiRows').innerHTML=models.size?[...models].map(([k,v])=>{const [m,f,s]=k.split('|');return '<tr><td>'+esc(m)+'</td><td>'+esc(f)+'</td><td>'+num(v.calls)+'</td><td>'+num(v.tokens)+'</td><td>'+money(v.cost)+'</td><td>'+esc(s)+'</td></tr>'}).join(''):'<tr><td colspan="6" class="empty">Hakuna AI usage logs zilizorekodiwa kwa siku 30.</td></tr>';
 $('providerState').textContent='Provider health checks hazijaunganishwa';$('searchDelta').textContent=events.error?'Data haipatikani':rows.length+' events · last 30 days';
}
$('indexCatalog').addEventListener('click',async()=>{
 const button=$('indexCatalog');button.disabled=true;button.textContent='Indexing…';
 try{
  let total=0,remaining=0,failed=0,round=0;
  do{
   const {data,error}=await db.functions.invoke('zune-index-search-catalog',{body:{limit:100}});
   if(error)throw error;
   total+=Number(data?.indexed||0);failed+=Number(data?.failed||0);remaining=Number(data?.remaining||0);round++;
   notice('AI Catalog indexing: '+num(total)+' bidhaa zime-indexiwa; '+num(remaining)+' zimesalia.');
   if(!data?.processed||!data?.indexed||round>=25)break;
  }while(remaining>0);
  notice('AI Catalog indexing imekamilika kwa batch hii. Indexed: '+num(total)+', failed: '+num(failed)+', pending: '+num(remaining)+'.');
  await load();
 }catch(error){notice('AI indexing imeshindwa: '+(error.message||String(error)),true);}
 finally{button.disabled=false;button.textContent='✦ Index AI Catalog';}
});
$('refresh').addEventListener('click',load);load().catch(e=>{notice('Hitilafu: '+e.message,true);$('connection').textContent='Error'});
})();