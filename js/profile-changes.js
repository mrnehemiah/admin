document.addEventListener("DOMContentLoaded",()=>{
 const $=s=>document.querySelector(s), esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const client=()=>window.zuneSupabase;
 const labels={full_name:"Full Name / Jina",date_of_birth:"Date of Birth / Tarehe ya kuzaliwa",gender:"Gender / Jinsia"};
 let rows=[];
 async function load(){
  const host=$("#pcList");host.innerHTML='<div class="pc-empty">Inapakia maombi...</div>';
  try{
   if(!client())throw new Error("Supabase haijaunganishwa.");
   const {data,error}=await client().rpc("zune_admin_list_profile_change_requests",{p_status:"all",p_limit:250});
   if(error)throw error;rows=Array.isArray(data)?data:[];
   $("#pcPending").textContent=rows.filter(x=>x.status==="pending").length;
   $("#pcApproved").textContent=rows.filter(x=>x.status==="approved").length;
   $("#pcRejected").textContent=rows.filter(x=>x.status==="rejected").length;
   const filtered=rows.filter(x=>$("#pcFilter").value==="all"||x.status===$("#pcFilter").value);
   if(!filtered.length){host.innerHTML='<div class="pc-empty">Hakuna maombi katika kundi hili.</div>';return;}
   host.innerHTML=filtered.map(r=>'<article class="pc-request"><div class="pc-request-head"><div><h3>'+esc(labels[r.field_name]||r.field_name)+'</h3><p>'+esc(r.requester_name||"Mtumiaji")+' · '+esc(r.requester_email||"")+' · '+esc(r.zune_id||"")+'</p></div><span class="pc-tag '+esc(r.status)+'">'+esc(r.status.toUpperCase())+'</span></div><div class="pc-values"><div class="pc-value"><small>OLD VALUE</small><strong>'+esc(r.old_value||"—")+'</strong></div><div class="pc-value"><small>REQUESTED VALUE</small><strong>'+esc(r.new_value||"—")+'</strong></div></div><p><strong>Sababu:</strong> '+esc(r.reason)+'</p><p><strong>Tarehe:</strong> '+new Date(r.created_at).toLocaleString("sw-TZ")+'</p>'+(r.admin_note?'<p><strong>Maelezo ya Admin:</strong> '+esc(r.admin_note)+'</p>':"")+(r.status==="pending"?'<div class="pc-actions"><button class="pc-approve" data-review="approved" data-id="'+esc(r.id)+'">Approve</button><button class="pc-reject" data-review="rejected" data-id="'+esc(r.id)+'">Reject</button></div>':"")+'</article>').join("");
  }catch(e){host.innerHTML='<div class="pc-empty">Imeshindikana kupakia: '+esc(e.message||e)+'</div>';console.error(e);}
 }
 $("#pcFilter").addEventListener("change",load);
 $("#pcList").addEventListener("click",async e=>{
  const btn=e.target.closest("[data-review]");if(!btn)return;
  const decision=btn.dataset.review,id=btn.dataset.id;
  const note=window.prompt(decision==="approved"?"Maelezo ya Admin (hiari):":"Sababu ya kukataa ombi hili:");
  if(note===null)return;
  if(decision==="rejected"&&!note.trim()){window.alert("Andika sababu ya kukataa.");return;}
  btn.disabled=true;
  try{const {error}=await client().rpc("zune_admin_review_profile_change_request",{p_request_id:id,p_decision:decision,p_admin_note:note.trim()||null});if(error)throw error;await load();}
  catch(err){window.alert(err.message||"Imeshindikana kuhifadhi uamuzi.");btn.disabled=false;}
 });
 load();
});
