(function(){
  "use strict";
  const db=()=>window.ZUNE_CORE?.db?.()||window.zuneSupabase;
  function valid(v,f){return /^#[0-9a-f]{6}$/i.test(String(v||""))?v:f;}
  async function applyAdminTemplate(){
    try{
      const client=db();if(!client)return;
      const {data:d,error}=await client.from("zune_template_deployments").select("theme_asset_id").eq("surface","admin_dashboard").eq("is_active",true).maybeSingle();
      if(error)throw error;if(!d?.theme_asset_id)return;
      const {data:a,error:e}=await client.from("zune_theme_assets").select("title,config,status").eq("id",d.theme_asset_id).eq("scope","official").eq("status","published").maybeSingle();
      if(e)throw e;if(!a)return;
      const t=a.config?.admin_manager?.marketplace_theme||{},root=document.documentElement;
      const primary=valid(t.primary,"#087a55"),accent=valid(t.accent,"#d9b66c"),page=valid(t.page,"#f4f7f5"),surface=valid(t.surface,"#ffffff"),text=valid(t.text,"#17251f"),muted=valid(t.muted,"#74827a");
      const radius=/^(8|10|12|14|16|18|20|22|24)px$/.test(t.radius)?t.radius:"16px";
      root.style.setProperty("--zune-admin-template-primary",primary);root.style.setProperty("--zune-admin-template-accent",accent);
      root.style.setProperty("--zune-admin-template-page",page);root.style.setProperty("--zune-admin-template-surface",surface);
      root.style.setProperty("--zune-admin-template-text",text);root.style.setProperty("--zune-admin-template-muted",muted);
      root.style.setProperty("--zune-admin-template-radius",radius);
      let style=document.getElementById("zune-admin-template-runtime");if(!style){style=document.createElement("style");style.id="zune-admin-template-runtime";document.head.appendChild(style);}
      style.textContent=":root{--gold-2:var(--zune-admin-template-accent);--line:color-mix(in srgb,var(--zune-admin-template-accent) 24%,transparent)}.main-area .panel,.main-area .metric-card,.main-area .danger-control-card{border-radius:var(--zune-admin-template-radius)!important}.main-area .primary-btn,.main-area .nav-link.active{border-color:var(--zune-admin-template-primary)!important}.main-area .primary-btn{background:var(--zune-admin-template-primary)!important;color:#fff!important}";
      root.dataset.zuneAdminTemplate=a.title||"custom";
    }catch(err){console.warn("Admin template deployment not applied",err);}
  }
  applyAdminTemplate();
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)applyAdminTemplate();});
  try{const client=db();client?.channel("zune-admin-template-live").on("postgres_changes",{event:"*",schema:"public",table:"zune_template_deployments",filter:"surface=eq.admin_dashboard"},applyAdminTemplate).subscribe();}catch(_){}
})();