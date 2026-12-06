(() => {
'use strict';
const PROJECT='rpkogiieegqgxqbzwxwo', $=(r,s)=>s?r.querySelector(s):document.querySelector(r);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state={active:'overview',cache:{},busy:false};
const menus=[['overview','◈','Project Overview'],['database','▦','Database & Tables'],['auth','♙','Authentication'],['storage','▧','Storage'],['functions','⌘','Edge Functions'],['security','⬡','Security & RLS'],['logs','◷','Logs & Audit'],['api','⌁','API & Settings']];
function table(headers,rows){return '<div class="sm-table-scroll"><table class="sm-data-table"><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+(rows.length?rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+headers.length+'" class="sm-empty">Hakuna taarifa za kuonyesha.</td></tr>')+'</tbody></table></div>'}
function panel(title,body,meta=''){return '<article class="sm-card"><div class="sm-card-head"><h4>'+title+'</h4>'+(meta?'<span>'+meta+'</span>':'')+'</div>'+body+'</article>'}
function render(s){
s.innerHTML='<div class="section-intro sm-intro"><div><p class="eyebrow">ZUNE INFRASTRUCTURE</p><h2>Supabase Management</h2><p>Enterprise Control Center · '+PROJECT+'</p></div><div class="sm-intro-actions"><span id="smStatus" class="badge-pill warning">Inasubiri muunganisho</span><button class="primary-btn" id="smRefresh" type="button">↻ Refresh</button></div></div>'+
'<div class="sm-hero"><div><span class="sm-kicker">SECURE PROJECT OPERATIONS</span><h3>ZUNE Supabase Control Center</h3><p>Usimamizi wa project ndani ya ZUNE Admin. Vitendo vyote vinapitia backend yenye uthibitishaji wa Admin na ruhusa za kusoma.</p><small>Project ref: <b>'+PROJECT+'</b> · <span id="smLastCheck">Haijakaguliwa</span></small></div><div class="sm-hero-chip"><span class="sm-pulse"></span> Protected Admin Workspace</div></div>'+
'<div class="sm-stat-grid"><article><span>Project</span><strong id="smProjectState">—</strong><small>Supabase status</small></article><article><span>Database tables</span><strong id="smTableCount">—</strong><small>Metadata inventory</small></article><article><span>Edge Functions</span><strong id="smFunctionCount">—</strong><small>Deployments</small></article><article><span>Storage buckets</span><strong id="smBucketCount">—</strong><small>Object storage</small></article></div>'+
'<div class="sm-workspace"><aside class="sm-sidebar panel"><p class="eyebrow">MANAGEMENT MENU</p>'+menus.map((m,i)=>'<button class="sm-tab '+(!i?'active':'')+'" type="button" data-sm-tab="'+m[0]+'"><span>'+m[1]+'</span>'+m[2]+'</button>').join('')+'</aside><main class="sm-main">'+
'<section class="sm-pane active" data-sm-pane="overview"><div class="sm-pane-heading"><div><p class="eyebrow">PROJECT HEALTH</p><h3>Project Overview</h3><p class="muted">Taarifa za project na afya ya huduma.</p></div><button class="secondary-btn sm-load" data-load="overview">Kagua project</button></div><div id="smOverview" class="sm-card-grid">'+panel('Project details','Inasubiri ukaguzi…')+panel('Service health','Inasubiri ukaguzi…')+panel('Security connection','Backend protected · Admin verification')+'</div><div class="sm-callout"><b>Ulinzi:</b> Hakuna secret value au service-role key inayoonyeshwa kwenye ukurasa huu.</div></section>'+
'<section class="sm-pane" data-sm-pane="database"><div class="sm-pane-heading"><div><p class="eyebrow">POSTGRES METADATA</p><h3>Database & Tables</h3><p class="muted">Orodha ya tables, columns na RLS status.</p></div><button class="secondary-btn sm-load" data-load="tables">Refresh tables</button></div><div id="smTables">'+panel('Database inventory','Bonyeza Refresh tables.')+'</div><div class="sm-card sm-sql"><div class="sm-card-head"><h4>Read-only SQL Explorer</h4><span>SELECT / WITH only</span></div><textarea id="smSql" rows="5" spellcheck="false" placeholder="SELECT table_schema, table_name FROM information_schema.tables WHERE table_schema=$public$ LIMIT 50;"></textarea><button class="primary-btn" id="smRunSql" type="button">Run read-only query</button><div id="smSqlResult"></div></div></section>'+
'<section class="sm-pane" data-sm-pane="auth"><div class="sm-pane-heading"><div><p class="eyebrow">IDENTITY CONTROL</p><h3>Authentication</h3><p class="muted">Orodha ya akaunti, hali ya uthibitishaji na last sign-in.</p></div><button class="secondary-btn sm-load" data-load="auth_users">Load users</button></div><div id="smUsers">'+panel('Auth users','Bonyeza Load users.')+'</div><div class="sm-callout">Usimamizi wa password, kufuta akaunti na kubadilisha role hautatekelezwa bila hatua maalumu ya Admin na uthibitisho wa backend.</div></section>'+
'<section class="sm-pane" data-sm-pane="storage"><div class="sm-pane-heading"><div><p class="eyebrow">OBJECT STORAGE</p><h3>Storage Management</h3><p class="muted">Buckets, visibility na file limits.</p></div><button class="secondary-btn sm-load" data-load="storage">Load buckets</button></div><div id="smBuckets">'+panel('Storage buckets','Bonyeza Load buckets.')+'</div></section>'+
'<section class="sm-pane" data-sm-pane="functions"><div class="sm-pane-heading"><div><p class="eyebrow">SERVERLESS COMPUTE</p><h3>Edge Functions</h3><p class="muted">Deployment inventory na JWT protection status.</p></div><button class="secondary-btn sm-load" data-load="functions">Load functions</button></div><div id="smFunctions">'+panel('Edge Functions','Bonyeza Load functions.')+'</div><div class="sm-callout">Deploy, update na delete vitahitaji hatua tofauti za uthibitisho. Hapa hakuna deploy inayofanyika moja kwa moja.</div></section>'+
'<section class="sm-pane" data-sm-pane="security"><div class="sm-pane-heading"><div><p class="eyebrow">DATABASE PROTECTION</p><h3>Security & RLS</h3><p class="muted">RLS policies na Supabase Security Advisor.</p></div><button class="secondary-btn sm-load" data-load="policies">Inspect RLS</button></div><div id="smPolicies">'+panel('RLS policies','Bonyeza Inspect RLS.')+'</div><div class="sm-actions-row"><button class="secondary-btn sm-load" data-load="security_advisors">Run Security Advisor</button><button class="secondary-btn sm-load" data-load="secrets">Inspect secret names</button></div><div id="smAdvisor"></div><div id="smSecrets"></div></section>'+
'<section class="sm-pane" data-sm-pane="logs"><div class="sm-pane-heading"><div><p class="eyebrow">OBSERVABILITY</p><h3>Logs & Audit</h3><p class="muted">Project logs za saa iliyopita pamoja na audit trail ya Admin.</p></div><button class="secondary-btn sm-load" data-load="logs">Load project logs</button></div><div id="smLogs">'+panel('Project logs','Bonyeza Load project logs.')+'</div></section>'+
'<section class="sm-pane" data-sm-pane="api"><div class="sm-pane-heading"><div><p class="eyebrow">PROJECT CONFIGURATION</p><h3>API & Settings</h3><p class="muted">API key metadata na project configuration. Key values hazionyeshwi.</p></div><button class="secondary-btn sm-load" data-load="api_keys">Inspect API keys</button></div><div id="smApiKeys">'+panel('API keys','Bonyeza Inspect API keys.')+'</div><div class="sm-callout">Secret values na database passwords hazisomwi wala kurudishwa kwenye browser. Mabadiliko ya project settings yataongezwa baada ya kuidhinishwa na kujaribiwa.</div></section>'+
'</main></div><p class="sm-footnote">ZUNE Premium Admin · Secure management workspace</p>';
}
async function invoke(action,extra={}){
 const db=window.zuneSupabase;if(!db)throw new Error('Supabase client haijapatikana.');
 const {data:{session},error:se}=await db.auth.getSession();if(se)throw se;if(!session?.access_token)throw new Error('Admin session haipo. Ingia tena.');
 const {data,error}=await db.functions.invoke('zune-supabase-management',{body:{action,...extra}});
 if(error)throw new Error(error.message||'Backend request failed.');
 if(data?.error)throw new Error(data.error);
 return data||{};
}
function renderRows(target,headers,rows){target.innerHTML=table(headers,rows)}
async function load(s,action){
 const host=({'overview':'#smOverview','tables':'#smTables','auth_users':'#smUsers','storage':'#smBuckets','functions':'#smFunctions','policies':'#smPolicies','security_advisors':'#smAdvisor','secrets':'#smSecrets','logs':'#smLogs','api_keys':'#smApiKeys'})[action];
 const el=host?$(s,host):null;if(el)el.innerHTML=panel('Inapakia…','Tafadhali subiri.');
 try{
 const d=await invoke(action);state.cache[action]=d;
 if(action==='overview'){
 const p=d.project||{};$('#smProjectState').textContent=p.status||'Connected';
 $('#smOverview').innerHTML=panel('Project details','<dl class="sm-dl"><dt>Project</dt><dd>'+esc(p.name||'ZUNE')+'</dd><dt>Reference</dt><dd>'+esc(p.id||PROJECT)+'</dd><dt>Region</dt><dd>'+esc(p.region||'—')+'</dd><dt>Created</dt><dd>'+esc(p.inserted_at||'—')+'</dd></dl>')+panel('Service health','<pre class="sm-json">'+esc(JSON.stringify(d.health,null,2))+'</pre>')+panel('Security connection','<span class="sm-state-ok">Admin verified</span><p>Management API token is protected in Edge Function secrets.</p>');
 }else if(action==='tables'){
 const rows=(d.tables||[]).map(x=>[esc(x.schema_name),'<b>'+esc(x.table_name)+'</b>',esc(x.column_count),esc(x.estimated_rows),'<span class="sm-pill '+(x.rls_enabled?'ok':'warn')+'">'+(x.rls_enabled?'Enabled':'Disabled')+'</span>']);
 $('#smTableCount').textContent=rows.length;renderRows(el,['Schema','Table','Columns','Est. rows','RLS'],rows);
 }else if(action==='auth_users'){
 const rows=(d.users||[]).map(x=>[esc(x.email||x.phone||'—'),'<code>'+esc(x.id)+'</code>',esc(x.confirmed_at?'Verified':'Pending'),esc(x.last_sign_in_at||'—'),esc((x.providers||[]).join(', ')||'—')]);
 renderRows(el,['Email / Phone','User ID','Verification','Last sign-in','Providers'],rows);
 }else if(action==='storage'){
 const rows=(d.buckets||[]).map(x=>['<b>'+esc(x.name)+'</b>',esc(x.id),x.public?'Public':'Private',esc(x.file_size_limit||'Default'),esc((x.allowed_mime_types||[]).join(', ')||'All')]);
 $('#smBucketCount').textContent=rows.length;renderRows(el,['Bucket','ID','Visibility','File limit','Allowed types'],rows);
 }else if(action==='functions'){
 const list=Array.isArray(d.functions)?d.functions:(d.functions?.functions||[]);
 $('#smFunctionCount').textContent=list.length;
 renderRows(el,['Function','Status','Version','JWT verification','Updated'],list.map(x=>['<b>'+esc(x.slug||x.name)+'</b>',esc(x.status||'—'),esc(x.version??'—'),x.verify_jwt?'Required':'Disabled',esc(x.updated_at||'—')]));
 }else if(action==='policies'){
 const list=Array.isArray(d.policies)?d.policies:(d.policies?.result||d.policies?.data||[]);
 renderRows(el,['Schema','Table','Policy','Command','Roles','Using'],list.map(x=>[esc(x.schemaname),esc(x.tablename),'<b>'+esc(x.policyname)+'</b>',esc(x.cmd),esc((x.roles||[]).join(', ')),esc(x.qual||'—')]));
 }else if(action==='security_advisors'){
 el.innerHTML=panel('Security Advisor','<pre class="sm-json">'+esc(JSON.stringify(d.advisors,null,2))+'</pre>');
 }else if(action==='secrets'){
 renderRows(el,['Secret name','Last updated','Value'],(d.secrets||[]).map(x=>['<b>'+esc(x.name)+'</b>',esc(x.updated_at||'—'),'<span class="sm-pill ok">Hidden</span>']));
 }else if(action==='logs'){
 el.innerHTML=panel('Project logs','<pre class="sm-json">'+esc(JSON.stringify(d.logs,null,2))+'</pre>','Last 60 minutes');
 }else if(action==='api_keys'){
 renderRows(el,['Key label','Type','Created','Secret value'],(d.keys||[]).map(x=>[esc(x.name),esc(x.type||'—'),esc(x.created_at||'—'),'<span class="sm-pill ok">Never exposed</span>']));
 }
 $('#smStatus').textContent='Backend connected';$('#smStatus').className='badge-pill success';$('#smLastCheck').textContent='Last check: '+new Date().toLocaleString();
 }catch(e){if(el)el.innerHTML=panel('Haikuweza kupakia','<p class="sm-error">'+esc(e.message)+'</p>');$('#smStatus').textContent='Connection needs attention';$('#smStatus').className='badge-pill warning';}
}
function init(){const s=document.querySelector('[data-section="supabase-management"]');if(!s||s.dataset.enterpriseReady)return;s.dataset.enterpriseReady='1';render(s);
 s.addEventListener('click',e=>{const tab=e.target.closest('[data-sm-tab]');if(tab){state.active=tab.dataset.smTab;s.querySelectorAll('[data-sm-tab]').forEach(x=>x.classList.toggle('active',x===tab));s.querySelectorAll('[data-sm-pane]').forEach(x=>x.classList.toggle('active',x.dataset.smPane===state.active));}
 const loadBtn=e.target.closest('[data-load]');if(loadBtn)load(s,loadBtn.dataset.load);
 if(e.target.closest('#smRefresh'))load(s,'overview');
 if(e.target.closest('#smRunSql'))runSql(s);
 });
 if(location.hash==='#supabase-management')load(s,'overview');
}
async function runSql(s){const q=$('#smSql').value.trim(),out=$('#smSqlResult');out.innerHTML='';try{if(!q)throw new Error('Andika SELECT query kwanza.');const d=await invoke('read_query',{query:q});out.innerHTML=table(Object.keys((d.rows||[])[0]||{}), (d.rows||[]).map(r=>Object.values(r).map(v=>esc(typeof v==='object'?JSON.stringify(v):v))));}catch(e){out.innerHTML='<p class="sm-error">'+esc(e.message)+'</p>';}}
function activateIfVisible(){const s=document.querySelector('[data-section="supabase-management"]');if(!s)return;const visible=s.classList.contains('active')||location.hash==='#supabase-management';if(visible){if(!s.dataset.enterpriseReady)init();if(!state.cache.overview&&!state.busy){state.busy=true;load(s,'overview').finally(()=>{state.busy=false;});}}}
window.addEventListener('hashchange',activateIfVisible);
document.addEventListener('click',e=>{if(e.target.closest('[data-page="supabase-management"]'))setTimeout(activateIfVisible,0);});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{init();activateIfVisible();});else{init();activateIfVisible();}
})();