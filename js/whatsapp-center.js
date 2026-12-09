(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let conversations = [], selected = null, messages = [], loading = false;
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const client = () => window.zuneSupabase;
  const invoke = async (body) => {
    const { data, error } = await client().functions.invoke("zune-whatsapp-admin", { body });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    return data;
  };
  const toast = (message, bad=false) => { $("waNotice").textContent=message; $("waNotice").style.borderColor=bad?"#e36e7070":"#d9b66c44"; };
  const date = (v) => v ? new Intl.DateTimeFormat("sw-TZ",{dateStyle:"short",timeStyle:"short"}).format(new Date(v)) : "—";
  function renderConversations() {
    const q = $("waSearch").value.toLowerCase().trim();
    const rows = conversations.filter(c => !q || (c.phone_e164+" "+(c.display_name||"")).toLowerCase().includes(q));
    $("waConversations").innerHTML = rows.length ? rows.map(c => `<button class="wa-conversation ${selected?.id===c.id?"active":""}" data-wa-id="${esc(c.id)}"><strong>${esc(c.display_name||c.phone_e164)}</strong><small>${esc(c.phone_e164)} · ${date(c.last_message_at)}</small></button>`).join("") : '<p class="wa-empty">Hakuna mazungumzo yaliyopatikana.</p>';
  }
  async function loadConversations() {
    const data = await invoke({action:"list"}); conversations=data.conversations||[];
    $("waConversationCount").textContent=String(conversations.length);
    $("waOpenCount").textContent=String(conversations.filter(c=>c.window_expires_at&&new Date(c.window_expires_at)>new Date()).length);
    renderConversations();
    if(selected){const fresh=conversations.find(c=>c.id===selected.id);if(fresh)selected=fresh;else selected=null;}
  }
  async function loadMessages() {
    if(!selected)return;
    const data=await invoke({action:"messages",conversation_id:selected.id});messages=data.messages||[];
    $("waChatName").textContent=selected.display_name||selected.phone_e164;
    $("waChatPhone").textContent=selected.phone_e164;
    const open=selected.window_expires_at&&new Date(selected.window_expires_at)>new Date();
    $("waWindowBadge").textContent=open?"Dirisha la saa 24 liko wazi":"Template inahitajika";
    $("waWindowBadge").classList.toggle("closed",!open);
    $("waMessages").innerHTML=messages.length?messages.map(m=>`<div class="wa-bubble ${m.direction==="outbound"?"outbound":""}">${esc(m.body||("Template: "+(m.template_name||"")))}<small>${date(m.created_at)} · ${esc(m.status)}</small></div>`).join(""):'<p class="wa-empty">Hakuna ujumbe bado.</p>';
    $("waMessages").scrollTop=$("waMessages").scrollHeight;
  }
  async function refresh() { if(loading)return;loading=true;try{await loadConversations();if(selected)await loadMessages();toast("WhatsApp inbox imesasishwa. Provider: "+(window.WA_PROVIDER_CONFIGURED?"configured":"subiri credentials za Meta"));}catch(e){toast("Imeshindikana kupakia WhatsApp inbox: "+e.message,true);}finally{loading=false;} }
  document.addEventListener("DOMContentLoaded", async () => {
    if(!client()){toast("Supabase haijaunganishwa.",true);return;}
    try {
      const {data:{session}}=await client().auth.getSession();
      if(!session){toast("Tafadhali ingia kama Admin kwanza.",true);return;}
      const {data:profile,error}=await client().from("profiles").select("role,account_status,removed_at").eq("id",session.user.id).single();
      if(error||profile.role!=="admin"||profile.removed_at||(profile.account_status&&profile.account_status!=="active")){toast("Huna ruhusa ya kufungua WhatsApp Center.",true);return;}
      $("waConnection").textContent="Supabase imeunganishwa";
      await refresh();
      setInterval(()=>{if(document.visibilityState==="visible")refresh();},20000);
    } catch(e){toast(e.message,true);}
    document.querySelectorAll("[data-tab]").forEach(btn=>btn.addEventListener("click",()=>{
      document.querySelectorAll("[data-tab]").forEach(x=>x.classList.toggle("active",x===btn));
      $("waInboxPanel").classList.toggle("active",btn.dataset.tab==="inbox");
      $("waBroadcastPanel").classList.toggle("active",btn.dataset.tab==="broadcast");
    }));
    $("waRefresh").addEventListener("click",refresh);
    $("waSearch").addEventListener("input",renderConversations);
    $("waConversations").addEventListener("click",async e=>{const b=e.target.closest("[data-wa-id]");if(!b)return;selected=conversations.find(c=>c.id===b.dataset.waId)||null;renderConversations();try{await loadMessages();}catch(err){toast(err.message,true);}});
    $("waUseTemplate").addEventListener("change",e=>{$("waTemplateName").hidden=!e.target.checked;$("waReplyText").placeholder=e.target.checked?"Andika jina la template badala ya ujumbe...":"Andika ujumbe...";});
    $("waReplyForm").addEventListener("submit",async e=>{
      e.preventDefault();if(!selected){toast("Chagua mazungumzo kwanza.",true);return;}
      const useTemplate=$("waUseTemplate").checked, body=$("waReplyText").value.trim(), template_name=$("waTemplateName").value.trim();
      if(useTemplate&&!template_name){toast("Weka jina la template iliyoidhinishwa.",true);return;}
      if(!useTemplate&&!body){toast("Andika ujumbe.",true);return;}
      try{await invoke({action:"send",conversation_id:selected.id,body:useTemplate?"":body,template_name:useTemplate?template_name:""});$("waReplyText").value="";await loadMessages();toast("Ujumbe umetumwa kwa WhatsApp API.");}
      catch(err){toast("Ujumbe haukutumwa: "+err.message,true);}
    });
    $("waBroadcastForm").addEventListener("submit",async e=>{
      e.preventDefault();
      if(!confirm("Unathibitisha kutuma kampeni kwa watumiaji waliokubali matangazo?"))return;
      const btn=$("waBroadcastSend");btn.disabled=true;btn.textContent="Inatuma...";
      try{const result=await invoke({action:"broadcast",role:$("waAudience").value,template_name:$("waBroadcastTemplate").value.trim(),language:$("waBroadcastLanguage").value,campaign_name:$("waCampaignName").value.trim()});$("waBroadcastResult").textContent=`Imetumwa: ${result.sent}; Imeshindwa: ${result.failed}; Walengwa: ${result.total}`;toast("Matokeo ya kampeni yamehifadhiwa kwenye audit log.");}
      catch(err){$("waBroadcastResult").textContent=err.message;toast("Kampeni haikutumwa: "+err.message,true);}
      finally{btn.disabled=false;btn.textContent="Tuma kampeni";}
    });
  });
})();