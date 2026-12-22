(() => {
'use strict';
const $=id=>document.getElementById(id);
let client=null,ready=false,templates=[];
function toast(message){const host=$('toastHost');const node=document.createElement('div');node.className='toast';node.textContent=message;host.append(node);setTimeout(()=>node.remove(),4500)}
function setReady(value,detail=''){
 ready=value;$('sendBtn').disabled=!ready;$('sendBtn').textContent=ready?'Tuma kupitia Smart Chat':'Dispatch haijawezeshwa';
 $('serviceStatus').textContent=ready?'READY':'HAIJAWEZESHWA';$('serviceDetail').textContent=detail||(ready?'Secure dispatch + management API verified':'Backend configuration inasubiri');
 $('trackingStatus').textContent=ready?'Audit API ready':'Inasubiri API';
}
async function invoke(body){const {data,error}=await client.functions.invoke('zune-smart-chat-dispatch',{body});if(error)throw error;if(data?.error)throw new Error(data.error);return data}
function showFailure(label,error){toast(label+': '+(error?.message||String(error)))}
async function loadOverview(){
 const data=await invoke({action:'overview'}),m=data.metrics||{};
 $('metricLinks').textContent=Number(m.active_links||0).toLocaleString();
 $('metricDispatches').textContent=Number(m.dispatches||0).toLocaleString();
 $('metricNotifications').textContent=Number(m.notifications||0).toLocaleString();
 $('metricRead').textContent=Number(m.read||0).toLocaleString();
 $('metricUnread').textContent=Number(m.unread||0).toLocaleString();
}
async function loadAudit(){
 const host=$('auditList');if(!host)return;
 host.replaceChildren();
 try{
  const data=await invoke({action:'history'}),rows=data.dispatches||[];
  if(!rows.length){host.className='audit-empty';host.textContent='Hakuna dispatch zilizorekodiwa bado.';return}
  host.className='audit-list';
  for(const row of rows){
   const item=document.createElement('article');item.className='audit-row';
   const info=document.createElement('div');info.className='audit-row-info';
   const title=document.createElement('b');title.textContent=row.title_en&&row.title_en!==row.title?row.title+' / '+row.title_en:row.title;
   const meta=document.createElement('small');meta.textContent=row.audience.replace('_',' ')+' · '+row.category+' · '+new Date(row.created_at).toLocaleString('sw-TZ');
   info.append(title,meta);
   const stats=row.recipient_stats||{};
   const count=document.createElement('span');count.className='audit-count';count.textContent=(stats.accepted??row.accepted_count??0)+' accepted · '+(stats.failed??row.failed_count??0)+' failed · '+(stats.pending??0)+' pending · '+(stats.read??0)+' read';
   const status=document.createElement('span');status.className='audit-status '+row.status;status.textContent=row.status;
   item.append(info,count,status);
   if(Number(stats.failed??row.failed_count??0)>0){const retry=document.createElement('button');retry.type='button';retry.className='btn btn-ghost audit-retry';retry.textContent='Retry failed';retry.addEventListener('click',async()=>{retry.disabled=true;retry.textContent='Inajaribu...';try{const result=await invoke({action:'retry',dispatch_id:row.id});toast('Retry: '+result.accepted+' accepted, '+result.failed+' failed, '+result.pending+' pending');await Promise.all([loadAudit(),loadOverview()])}catch(error){showFailure('Retry imeshindikana',error);retry.disabled=false;retry.textContent='Retry failed'}});item.append(retry)}
   host.append(item);
  }
 }catch(error){host.className='audit-empty';host.textContent='Audit haijapatikana: '+(error.message||String(error))}
}
async function loadTemplates(){
 const data=await invoke({action:'templates',operation:'list'});templates=data.templates||[];
 const select=$('templateSelect'),previous=select.value;select.replaceChildren();
 const first=document.createElement('option');first.value='';first.textContent='Chagua template';select.append(first);
 for(const t of templates){const option=document.createElement('option');option.value=t.id;option.textContent=t.name+' · '+t.category;select.append(option)}
 if(templates.some(t=>t.id===previous))select.value=previous;
}
function updatePreview(){
 const title=$('messageTitle').value.trim(),body=$('messageBody').value,category=$('category').selectedOptions[0].text;
 const englishBody=$('messageBodyEn').value;
 $('previewTitle').textContent=title||'Kichwa cha ujumbe';$('previewBody').textContent=body||'Ujumbe wako utaonekana hapa.';$('previewCategory').textContent=category.toUpperCase();
 $('charCount').textContent=body.length;$('charCountEn').textContent=englishBody.length;
 const link=$('deepLink').value.trim(),anchor=$('previewLink');anchor.hidden=!link;anchor.textContent=link;anchor.removeAttribute('href');
}
function selectedTemplate(){return templates.find(t=>t.id===$('templateSelect').value)}
async function boot(){
 client=window.zuneSupabase;
 if(!client){setReady(false,'Supabase haijaunganishwa');return}
 try{
  const {data:{session},error:sessionError}=await client.auth.getSession();if(sessionError)throw sessionError;
  if(!session?.user){location.replace('login.html?redirect='+encodeURIComponent(location.pathname));return}
  const {data:profile,error}=await client.from('profiles').select('id,role,account_status').eq('id',session.user.id).maybeSingle();if(error)throw error;
  if(!profile||String(profile.role||'').toLowerCase()!=='admin'||(profile.account_status&&String(profile.account_status).toLowerCase()!=='active')){await client.auth.signOut();location.replace('login.html');return}
  $('adminName').textContent=profile.full_name||profile.display_name||'Admin Mkuu';
  const status=await invoke({action:'status'});
  if(status.ready){setReady(true,'Identity links, recipient audit, templates na dispatch secrets zimethibitishwa');await Promise.all([loadOverview(),loadAudit(),loadTemplates()])}
  else setReady(false,(status.missing||[]).length?'Missing secrets: '+status.missing.join(', '):(status.detail||'Management migrations au Smart Chat connection haipo'));
 }catch(error){setReady(false,error.message||'Admin authorization/backend check failed')}
}
document.addEventListener('DOMContentLoaded',()=>{
 boot();
 ['messageTitle','messageBody','messageTitleEn','messageBodyEn','category','deepLink'].forEach(id=>$(id).addEventListener('input',updatePreview));
 $('deliveryMode').value='in_app';$('deliveryMode').disabled=true;
 $('previewBtn').addEventListener('click',()=>{updatePreview();toast('Preview imesasishwa. Hakuna ujumbe uliotumwa.')});
 $('refreshOverview').addEventListener('click',async()=>{try{await Promise.all([loadOverview(),loadAudit()]);toast('Muhtasari umesasishwa.')}catch(e){showFailure('Imeshindikana kusasisha',e)}});
 $('dispatchForm').addEventListener('submit',async event=>{
  event.preventDefault();if(!ready||!client)return;
  const send=$('sendBtn');send.disabled=true;send.textContent='Inatuma...';
  try{
   const result=await invoke({action:'dispatch',audience:$('audience').value,category:$('category').value,priority:$('priority').value,title:$('messageTitle').value.trim(),message:$('messageBody').value.trim(),title_en:$('messageTitleEn').value.trim(),message_en:$('messageBodyEn').value.trim(),action_path:$('deepLink').value.trim()||'/smart-chat/home.html'});
   toast('Dispatch: '+result.accepted+' accepted, '+result.failed+' failed, '+result.pending+' pending link.');
   $('dispatchForm').reset();updatePreview();await Promise.all([loadAudit(),loadOverview()]);
  }catch(error){showFailure('Imeshindikana kutuma',error)}
  finally{send.disabled=!ready;send.textContent=ready?'Tuma kupitia Smart Chat':'Dispatch haijawezeshwa'}
 });
 $('refreshAudit').addEventListener('click',loadAudit);
 $('saveTemplate').addEventListener('click',async()=>{
  if(!ready)return;const name=$('templateName').value.trim();if(name.length<2){toast('Weka jina la template.');return}
  try{const result=await invoke({action:'templates',operation:'save',template:{name,category:$('category').value,priority:$('priority').value,title_sw:$('messageTitle').value.trim(),body_sw:$('messageBody').value.trim(),title_en:$('messageTitleEn').value.trim(),body_en:$('messageBodyEn').value.trim(),action_path:$('deepLink').value.trim()||'/smart-chat/home.html'}});
   $('templateHint').textContent='Template imehifadhiwa.';$('templateName').value='';await loadTemplates();$('templateSelect').value=result.template.id;toast('Template imehifadhiwa.');
  }catch(e){showFailure('Template haijahifadhiwa',e)}
 });
 $('applyTemplate').addEventListener('click',()=>{const t=selectedTemplate();if(!t){toast('Chagua template kwanza.');return}
  $('category').value=t.category;$('priority').value=t.priority;$('messageTitle').value=t.title_sw;$('messageBody').value=t.body_sw;$('messageTitleEn').value=t.title_en;$('messageBodyEn').value=t.body_en;$('deepLink').value=t.action_path;updatePreview();toast('Template imewekwa kwenye composer.')
 });
 $('deleteTemplate').addEventListener('click',async()=>{const t=selectedTemplate();if(!t){toast('Chagua template kwanza.');return}if(!confirm('Una uhakika unataka kufuta template '+t.name+'?'))return;
  try{await invoke({action:'templates',operation:'delete',id:t.id});await loadTemplates();toast('Template imefutwa.')}catch(e){showFailure('Template haijafutwa',e)}
 });
 $('menuBtn').addEventListener('click',()=>$('sidebar').classList.toggle('open'));
 $('logoutBtn').addEventListener('click',async()=>{if(client)await client.auth.signOut();location.href='login.html'});
 updatePreview();
});
})();
