(() => {
'use strict';
const $=id=>document.getElementById(id);
let client=null,ready=false;
function toast(message){const host=$('toastHost');const node=document.createElement('div');node.className='toast';node.textContent=message;host.append(node);setTimeout(()=>node.remove(),4500)}
function setReady(value,detail=''){
 ready=value;$('sendBtn').disabled=!ready;$('sendBtn').textContent=ready?'Tuma kupitia Smart Chat':'Dispatch haijawezeshwa';
 $('serviceStatus').textContent=ready?'READY':'HAIJAWEZESHWA';$('serviceDetail').textContent=detail|| (ready?'Secure dispatch + audit verified':'Backend configuration inasubiri');
 $('trackingStatus').textContent=ready?'Audit API ready':'Inasubiri API';
}
async function invoke(body){const {data,error}=await client.functions.invoke('zune-smart-chat-dispatch',{body});if(error)throw error;if(data?.error)throw new Error(data.error);return data}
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
   const count=document.createElement('span');count.className='audit-count';count.textContent=(row.accepted_count||0)+' accepted / '+(row.failed_count||0)+' failed';
   const status=document.createElement('span');status.className='audit-status '+row.status;status.textContent=row.status;
   item.append(info,count,status);host.append(item);
  }
 }catch(error){host.className='audit-empty';host.textContent='Audit haijapatikana: '+(error.message||String(error))}
}
async function boot(){
 client=window.zuneSupabase;
 if(!client){setReady(false,'Supabase haijaunganishwa');return}
 try{
  const {data:{session},error:sessionError}=await client.auth.getSession();
  if(sessionError)throw sessionError;
  if(!session?.user){location.replace('login.html?redirect='+encodeURIComponent(location.pathname));return}
  const {data:profile,error}=await client.from('profiles').select('id,role,account_status').eq('id',session.user.id).maybeSingle();
  if(error)throw error;
  if(!profile||String(profile.role||'').toLowerCase()!=='admin'||(profile.account_status&&String(profile.account_status).toLowerCase()!=='active')){
   await client.auth.signOut();location.replace('login.html');return;
  }
  $('adminName').textContent='Admin Mkuu';
  const status=await invoke({action:'status'});
  if(status.ready){setReady(true,'Identity links, dispatch secrets na audit table zimethibitishwa');await loadAudit()}
  else setReady(false,(status.missing||[]).length?'Missing secrets: '+status.missing.join(', '):(status.detail||'Migration au Smart Chat connection haipo'));
 }catch(error){setReady(false,error.message||'Admin authorization/backend check failed')}
}
function updatePreview(){
 const title=$('messageTitle').value.trim(),body=$('messageBody').value,category=$('category').selectedOptions[0].text;\n const englishBody=$('messageBodyEn').value;
 $('previewTitle').textContent=title||'Kichwa cha ujumbe';$('previewBody').textContent=body||'Ujumbe wako utaonekana hapa.';$('previewCategory').textContent=category.toUpperCase();$('charCount').textContent=body.length;$('charCountEn').textContent=englishBody.length;
 const link=$('deepLink').value.trim(),anchor=$('previewLink');anchor.hidden=!link;anchor.textContent=link;anchor.removeAttribute('href');
}
document.addEventListener('DOMContentLoaded',()=>{
 boot();
 ['messageTitle','messageBody','messageTitleEn','messageBodyEn','category','deepLink'].forEach(id=>$(id).addEventListener('input',updatePreview));
 $('deliveryMode').value='in_app';$('deliveryMode').disabled=true;
 $('previewBtn').addEventListener('click',()=>{updatePreview();toast('Preview imesasishwa. Hakuna ujumbe uliotumwa.')});
 $('dispatchForm').addEventListener('submit',async event=>{
  event.preventDefault();if(!ready||!client)return;
  const send=$('sendBtn');send.disabled=true;send.textContent='Inatuma...';
  try{
   const schedule=$('scheduleAt').value;
   const result=await invoke({action:'dispatch',audience:$('audience').value,category:$('category').value,priority:$('priority').value,title:$('messageTitle').value.trim(),message:$('messageBody').value.trim(),title_en:$('messageTitleEn').value.trim(),message_en:$('messageBodyEn').value.trim(),action_path:$('deepLink').value.trim()||'/smart-chat/home.html',schedule_at:schedule?new Date(schedule).toISOString():null});
   toast('Dispatch imekamilika: '+result.accepted+' accepted, '+result.failed+' failed, '+result.pending+' pending link.');
   $('dispatchForm').reset();updatePreview();await loadAudit();
  }catch(error){toast('Imeshindikana kutuma: '+(error.message||String(error)))}
  finally{send.disabled=!ready;send.textContent=ready?'Tuma kupitia Smart Chat':'Dispatch haijawezeshwa'}
 });
 $('refreshAudit').addEventListener('click',loadAudit);
 $('menuBtn').addEventListener('click',()=>$('sidebar').classList.toggle('open'));
 $('logoutBtn').addEventListener('click',async()=>{if(client)await client.auth.signOut();location.href='login.html'});
 updatePreview();
});
})();