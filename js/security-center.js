(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const state = { events: [], logins: [], cases: [], posture: null, loading: false, reviewing: false };
  const db = () => window.zuneSupabase;
  const val = v => v == null || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  const date = v => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? val(v) : d.toLocaleString('sw-TZ'); };
  const toast = (message, bad=false) => {
    const host = $('adminToastRegion');
    if (!host) { window.alert(message); return; }
    const item = document.createElement('div'); item.className = 'toast'; item.textContent = message;
    item.style.borderColor = bad ? '#e36e70' : '#36b982'; host.appendChild(item);
    window.setTimeout(() => item.remove(), 5500);
  };
  const set = (id, value) => { const el=$(id); if(el) el.textContent=val(value); };
  const empty = (body, cols, message) => {
    const tr=document.createElement('tr'),td=document.createElement('td');
    td.colSpan=cols;td.className='sc-empty';td.textContent=message;tr.appendChild(td);body.appendChild(tr);
  };
  const cell = (tr, value, cls) => {
    const td=document.createElement('td');td.textContent=val(value);
    if(cls) td.className=cls;tr.appendChild(td);return td;
  };
  const badge = (td, value, prefix) => {
    const b=document.createElement('span');b.className=prefix+' '+String(value||'').toLowerCase();b.textContent=val(value);td.replaceChildren(b);
  };
  async function verifyAdmin(client) {
    const {data:{session},error:sessionError}=await client.auth.getSession();
    if(sessionError) throw sessionError;
    if(!session?.user){location.replace('login.html?redirect='+encodeURIComponent(location.pathname+'#security'));throw new Error('Tafadhali ingia tena kwenye Admin.');}
    const {data:{user},error:userError}=await client.auth.getUser();
    if(userError||!user||user.id!==session.user.id){await client.auth.signOut();location.replace('login.html');throw new Error('Session haijathibitishwa.');}
    const {data:profile,error}=await client.from('profiles').select('id,role,account_status,full_name').eq('id',user.id).maybeSingle();
    if(error) throw error;
    if(!profile||String(profile.role||'').toLowerCase()!=='admin'||/blocked|suspend|disabled|removed/i.test(String(profile.account_status||''))){
      await client.auth.signOut();throw new Error('Akaunti hii haina mamlaka ya Admin Mkuu.');
    }
    const name=profile.full_name||user.email||'Admin Mkuu';
    set('scAdminName',name);set('scAdminRole','Admin Mkuu · verified');
    set('scSessionState','Authenticated session verified');set('scSessionMode','VERIFIED');
    return {user,profile};
  }
  function renderPosture(d) {
    state.posture=d;
    const score=Math.max(0,Math.min(100,Number(d.risk_score)||0));
    const level=String(d.risk_level||'unknown').toLowerCase();
    const color=level==='critical'||level==='high'?'#e36e70':level==='medium'?'#eaa35c':'#36b982';
    const ring=$('scRiskRing');
    if(ring){ring.style.setProperty('--sc-score',score+'%');ring.style.setProperty('--sc-color',color);}
    set('scRiskScore',score);set('scRiskLevel',level.toUpperCase());
    set('scAdminCount',d.admin_accounts_count);set('scRlsDisabled',d.public_tables_rls_disabled);
    set('scRlsNoPolicy',d.public_tables_rls_enabled_no_policy);set('scAnonDefiner',d.public_security_definer_anon_count);
    set('scUnreviewedDefiner',d.public_security_definer_anon_unreviewed_count);set('scPublicTables',d.public_tables_total);
    set('scHighEvents',d.high_security_events_7d);set('scAuditEvents',d.admin_audit_events_7d);
    set('scRiskNote',d.risk_scoring_note||'Operational indicator only; not a fraud verdict.');
    set('scGeneratedAt',date(d.generated_at));
    set('scAdminInvariant',Number(d.admin_accounts_count)===1?'Single Admin Mkuu invariant: OK':'Admin count requires review');
    set('scAdminInvariantChip',Number(d.admin_accounts_count)===1?'INVARIANT OK':'CHECK ADMIN COUNT');
    const chip=$('scAdminInvariantChip');if(chip)chip.className='sc-chip '+(Number(d.admin_accounts_count)===1?'live':'bad');
    const factors=Array.isArray(d.risk_factors)?d.risk_factors:[];
    set('scFindingCount',factors.length+' findings');
    const host=$('scRiskFactors');if(host){host.replaceChildren();if(!factors.length)emptyDiv(host,'Hakuna risk factor iliyoripotiwa na ukaguzi huu.');factors.forEach(f=>{
      const row=document.createElement('div');row.className='sc-row '+String(f.severity||'medium').toLowerCase();
      const mark=document.createElement('i');mark.className='sc-row-mark';
      const body=document.createElement('div');const title=document.createElement('b');title.textContent=val(f.message||f.code);
      const small=document.createElement('small');small.textContent='Severity: '+val(f.severity)+' · Count: '+val(f.count);
      body.append(title,small);row.append(mark,body);host.appendChild(row);
    });}
    renderNameList('scRlsNames',[...(d.public_tables_rls_disabled_names||[]),...(d.public_tables_rls_no_policy_names||[])],'Hakuna majedwali yaliyoripotiwa kwenye makundi haya.');
    const rpc=Array.isArray(d.public_security_definer_anon_functions)?d.public_security_definer_anon_functions:[];
    renderNameList('scRpcNames',rpc.map(x=>typeof x==='string'?x:(x.name||'RPC')+(x.arguments?'('+x.arguments+')':'')),'Hakuna RPC iliyoripotiwa.');
    set('scPostureMode','LIVE RPC');
  }
  function emptyDiv(host,message){const p=document.createElement('div');p.className='sc-empty';p.textContent=message;host.appendChild(p);}
  function renderNameList(id,items,message){
    const host=$(id);if(!host)return;host.replaceChildren();
    if(!items.length){emptyDiv(host,message);return;}
    items.forEach(item=>{const row=document.createElement('div');row.className='sc-row';const mark=document.createElement('i');mark.className='sc-row-mark';const b=document.createElement('b');b.textContent=val(item);row.append(mark,b);host.appendChild(row);});
  }
  function renderEvents(){
    const body=$('scEventsBody');if(!body)return;body.replaceChildren();
    const q=String($('scEventSearch')?.value||'').trim().toLowerCase();
    const sev=String($('scSeverityFilter')?.value||'').toLowerCase();
    const rows=state.events.filter(e=>{
      const hay=[e.event_type,e.source,e.severity,e.details,e.ip_address,e.user_id].map(val).join(' ').toLowerCase();
      return (!q||hay.includes(q))&&(!sev||String(e.severity||'').toLowerCase()===sev);
    });
    if(!rows.length)empty(body,6,state.events.length?'Hakuna tukio linalolingana na kichujio.':'Hakuna security events zilizorekodiwa.');
    rows.forEach(e=>{
      const tr=document.createElement('tr');cell(tr,e.event_type);cell(tr,e.source);
      const severity=cell(tr,'');badge(severity,e.severity,'sc-severity');
      cell(tr,e.ip_address||'—');const details=cell(tr,typeof e.details==='object'?JSON.stringify(e.details):e.details);
      if(details.textContent.length>260)details.textContent=details.textContent.slice(0,257)+'…';
      cell(tr,date(e.occurred_at));body.appendChild(tr);
    });
    set('scEventCount',rows.length+' / '+state.events.length+' events');set('scEventsMode','LIVE');
  }
  function renderLogins(){
    const body=$('scLoginBody');if(!body)return;body.replaceChildren();
    if(!state.logins.length)empty(body,4,'Hakuna login events zilizorekodiwa kwa sasa.');
    state.logins.forEach(e=>{
      const tr=document.createElement('tr');cell(tr,e.event_type);cell(tr,e.ip_address||'—');
      const ua=cell(tr,e.user_agent||e.details?.user_agent||'—');if(ua.textContent.length>100)ua.textContent=ua.textContent.slice(0,97)+'…';
      cell(tr,date(e.occurred_at));body.appendChild(tr);
    });
    const failed=state.logins.filter(x=>x.event_type==='login_failed').length;
    set('scFailedLogins',failed);set('scLoginCount',state.logins.length+' recent records');set('scLoginMode','LIVE');
  }
  function actionName(action){
    return ({revoke_all_sessions:'Revocation ya sessions zote',temporary_suspend_account:'Kusimamisha akaunti kwa muda',admin_session_review:'Ukaguzi wa akaunti ya Admin',review_only:'Ukaguzi wa kawaida'})[action]||val(action);
  }
  function renderCases(){
    const body=$('scCasesBody');if(!body)return;body.replaceChildren();
    if(!state.cases.length)empty(body,7,'Hakuna incident response cases kwenye kichujio hiki.');
    state.cases.forEach(item=>{
      const tr=document.createElement('tr');cell(tr,item.event_type);
      cell(tr,item.user_id||'—');const sev=cell(tr,'');badge(sev,item.severity,'sc-severity');
      cell(tr,actionName(item.action_type));const status=cell(tr,'');badge(status,item.status,'sc-status');
      cell(tr,date(item.created_at));const action=cell(tr,'');
      if(item.status==='pending_admin'){
        const wrap=document.createElement('div');wrap.className='sc-actions';
        const approve=document.createElement('button');approve.type='button';approve.className='approve';approve.textContent='Approve';
        approve.addEventListener('click',()=>reviewCase(item,'approve'));
        const reject=document.createElement('button');reject.type='button';reject.className='reject';reject.textContent='Reject';
        reject.addEventListener('click',()=>reviewCase(item,'reject'));wrap.append(approve,reject);action.appendChild(wrap);
      }else action.textContent=item.review_note||item.summary||'—';
      body.appendChild(tr);
    });
    set('scCaseCount',state.cases.length+' cases');set('scCasesMode','LIVE QUEUE');
  }
  async function reviewCase(item,decision){
    if(state.reviewing)return;
    const verb=decision==='approve'?'kuidhinisha':'kukataa';
    if(!window.confirm('Unataka '+verb+' hatua hii ya usalama?\n\nAina: '+actionName(item.action_type)+'\nAkaunti lengwa: '+(item.user_id||'Haijatajwa')+'\n\nHatua itatekelezwa na backend baada ya idhini.'))return;
    const reason=window.prompt('Andika sababu ya uamuzi (herufi 8–500). Itahifadhiwa kwenye audit log:');
    if(reason===null)return;
    if(reason.trim().length<8||reason.trim().length>500){toast('Sababu lazima iwe na herufi 8 hadi 500.',true);return;}
    state.reviewing=true;
    try{
      const {data,error}=await db().rpc('admin_review_security_response',{p_case_id:item.case_id,p_decision:decision,p_reason:reason.trim()});
      if(error)throw error;
      toast('Uamuzi umehifadhiwa: '+val(data?.status||decision));
      await loadCases();
      await loadPosture();
    }catch(e){toast(e.message||String(e),true);}
    finally{state.reviewing=false;}
  }
  async function loadCases(){
    const status=$('scCaseStatus')?.value||null;
    const {data,error}=await db().rpc('admin_list_security_response_cases',{p_status:status,p_limit:50});
    if(error)throw error;state.cases=Array.isArray(data)?data:[];renderCases();
  }
  async function loadPosture(){
    const {data,error}=await db().rpc('admin_security_posture_overview');
    if(error)throw error;if(!data||typeof data!=='object')throw new Error('Security posture RPC haikurudisha taarifa sahihi.');
    renderPosture(data);
  }
  async function refresh(){
    if(state.loading)return;state.loading=true;
    const btn=$('scRefreshBtn');if(btn){btn.disabled=true;btn.textContent='Inapakia…';}
    set('scPostureMode','REFRESHING');
    try{
      const client=db();if(!client)throw new Error('Supabase haijaunganishwa kwenye Admin.');
      await verifyAdmin(client);
      const results=await Promise.allSettled([
        loadPosture(),
        client.from('security_events').select('event_type,source,severity,occurred_at,details,user_id,ip_address,user_agent').order('occurred_at',{ascending:false}).limit(100),
        client.from('admin_login_events').select('event_type,ip_address,user_agent,details,occurred_at').order('occurred_at',{ascending:false}).limit(50),
        loadCases()
      ]);
      if(results[0].status==='rejected')throw results[0].reason;
      if(results[1].status==='fulfilled'&&!results[1].value.error){state.events=results[1].value.data||[];renderEvents();}
      else{state.events=[];set('scEventsMode','UNAVAILABLE');const body=$('scEventsBody');if(body){body.replaceChildren();empty(body,6,'Security events hazijapatikana: '+val(results[1].reason?.message||results[1].value?.error?.message));}}
      if(results[2].status==='fulfilled'&&!results[2].value.error){state.logins=results[2].value.data||[];renderLogins();}
      else{state.logins=[];set('scLoginMode','UNAVAILABLE');set('scFailedLogins','—');const body=$('scLoginBody');if(body){body.replaceChildren();empty(body,4,'Login history haipatikani kwa sasa.');}}
      if(results[3].status==='rejected'){state.cases=[];set('scCasesMode','UNAVAILABLE');const body=$('scCasesBody');if(body){body.replaceChildren();empty(body,7,'Incident queue haipatikani: '+val(results[3].reason?.message));}}
      set('scLastRefresh',date(new Date().toISOString()));
      const partial = results.slice(1).some(r => r.status === 'rejected' || (r.status === 'fulfilled' && r.value?.error));
      set('scOverallMode',partial?'PARTIAL DATA':'LIVE DATA');
    }catch(e){
      set('scOverallMode','CHECK CONNECTION');
      toast(e.message||String(e),true);console.error('ZUNE Security Center refresh:',e);
    }finally{state.loading=false;if(btn){btn.disabled=false;btn.textContent='↻ Refresh';}}
  }
  function exportEvents(){
    const rows=state.events;if(!rows.length){toast('Hakuna security events za ku-export.');return;}
    const fields=['event_type','source','severity','ip_address','details','occurred_at','user_id'];
    const quote=v=>{let s=val(v);if(/^[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
    const csv=[fields,...rows.map(r=>fields.map(f=>f==='occurred_at'?date(r[f]):val(r[f])))].map(r=>r.map(quote).join(',')).join('\\r\n');
    const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='zune-security-events-'+new Date().toISOString().slice(0,10)+'.csv';document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
  }
  document.addEventListener('DOMContentLoaded',()=>{
    $('scRefreshBtn')?.addEventListener('click',refresh);
    $('scExportBtn')?.addEventListener('click',exportEvents);
    $('scEventSearch')?.addEventListener('input',renderEvents);
    $('scSeverityFilter')?.addEventListener('change',renderEvents);
    $('scCaseStatus')?.addEventListener('change',()=>loadCases().catch(e=>toast(e.message||String(e),true)));
    refresh();
  });
  window.ZUNE_SECURITY_CENTER={refresh};
})();