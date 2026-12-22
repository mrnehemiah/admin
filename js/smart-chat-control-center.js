(() => {
'use strict';
const $=id=>document.getElementById(id);
let client=null;
function toast(message){const host=$('toastHost');const node=document.createElement('div');node.className='toast';node.textContent=message;host.append(node);setTimeout(()=>node.remove(),4000)}
async function boot(){
 client=window.zuneSupabase;
 if(!client){$('serviceStatus').textContent='Haipo';$('serviceDetail').textContent='Supabase haijaunganishwa';return;}
 try{
  const {data:{session},error:sessionError}=await client.auth.getSession();
  if(sessionError)throw sessionError;
  if(!session?.user){location.replace('login.html?redirect='+encodeURIComponent(location.pathname));return;}
  const {data:profile,error}=await client.from('profiles').select('id,role,account_status,full_name,display_name').eq('id',session.user.id).maybeSingle();
  if(error)throw error;
  if(!profile||String(profile.role||'').toLowerCase()!=='admin'||/blocked|suspend|disabled|removed/i.test(String(profile.account_status||''))){
   await client.auth.signOut();location.replace('login.html');return;
  }
  $('adminName').textContent=profile.display_name||profile.full_name||'Admin Mkuu';
  $('serviceStatus').textContent='Haijaunganishwa';
  $('serviceDetail').textContent='Secure dispatch endpoint haijasanidiwa';
  $('trackingStatus').textContent='Inasubiri API';
 }catch(error){$('serviceStatus').textContent='Imeshindikana';$('serviceDetail').textContent=error.message||'Admin authorization failed';$('dispatchHint').textContent='Imeshindikana kuthibitisha mamlaka ya Admin. '+(error.message||'');}
}
function updatePreview(){
 const title=$('messageTitle').value.trim(),body=$('messageBody').value,category=$('category').selectedOptions[0].text;
 $('previewTitle').textContent=title||'Kichwa cha ujumbe';$('previewBody').textContent=body||'Ujumbe wako utaonekana hapa.';$('previewCategory').textContent=category.toUpperCase();$('charCount').textContent=body.length;
 const link=$('deepLink').value.trim(),anchor=$('previewLink');anchor.hidden=!link;anchor.textContent=link;anchor.removeAttribute('href');
}
document.addEventListener('DOMContentLoaded',()=>{
 boot();
 ['messageTitle','messageBody','category','deepLink'].forEach(id=>$(id).addEventListener('input',updatePreview));
 $('previewBtn').addEventListener('click',()=>{updatePreview();toast('Preview imesasishwa. Hakuna ujumbe uliotumwa.')});
 $('dispatchForm').addEventListener('submit',event=>{event.preventDefault();toast('Dispatch imezuiwa: secure endpoint haijaunganishwa. Hakuna ujumbe uliotumwa.')});
 $('refreshAudit').addEventListener('click',()=>toast('Audit endpoint bado haijaunganishwa.'));
 $('menuBtn').addEventListener('click',()=>$('sidebar').classList.toggle('open'));
 $('logoutBtn').addEventListener('click',async()=>{if(client)await client.auth.signOut();location.href='login.html'});
 updatePreview();
});
})();