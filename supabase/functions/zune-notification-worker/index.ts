import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { renderZuneEmail } from "./email-templates.ts";

type Outbox = {
  id:string; campaign_id:string|null; type_id:string|null; user_id:string|null; channel:"email"|"in_app"|"push"; locale:string;
  payload:Record<string,unknown>; attempts:number; max_attempts:number; dedupe_key:string;
};
const cors={"Access-Control-Allow-Origin":"https://mrnehemiah.github.io","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-zune-cron-token","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const b64=(s:string)=>btoa(unescape(encodeURIComponent(s)));
const safe=(s:string)=>s.replace(/[\r\n]/g," ").trim();
async function write(conn:Deno.Conn|Deno.TlsConn,s:string){const b=new TextEncoder().encode(s);let i=0;while(i<b.length)i+=await conn.write(b.subarray(i));}
async function read(conn:Deno.Conn|Deno.TlsConn){const dec=new TextDecoder();let line="",all="",code=0;const one=new Uint8Array(1);while(all.length<12000){const n=await conn.read(one);if(n===null)throw Error("SMTP connection closed");line+=dec.decode(one.subarray(0,n));if(!line.endsWith("\n"))continue;const cur=line.replace(/[\r\n]+$/,"");line="";all+=cur+"\n";const m=cur.match(/^(\d{3})([ -])/);if(m){code=+m[1];if(m[2]===" ")return {code,text:all};}}throw Error("SMTP response too large");}
async function smtp(conn:Deno.Conn|Deno.TlsConn,ok:number[],cmd?:string){if(cmd)await write(conn,cmd+"\r\n");const r=await read(conn);if(!ok.includes(r.code))throw Error("SMTP_"+r.code);return r;}
function address(v:string){return (v.match(/<([^<>]+)>/)?.[1]??v).trim();}
async function sendEmail(to:string,subject:string,body:string,html:string){
 const host=Deno.env.get("SMTP_HOST")?.trim(),port=Number(Deno.env.get("SMTP_PORT")||"587"),user=Deno.env.get("SMTP_USER")?.trim(),pass=Deno.env.get("SMTP_PASS"),from=Deno.env.get("SMTP_FROM")?.trim();
 if(!host||!user||!pass||!from||![465,587].includes(port))throw Error("SMTP_CONFIG");
 if(/[\r\n<>]/.test(to)||!to.includes("@")||/[\r\n]/.test(from))throw Error("SMTP_ADDRESS_INVALID");
 const fromAddr=address(from);if(fromAddr.toLowerCase()!==user.toLowerCase())throw Error("SMTP_FROM_MISMATCH");
 let c:Deno.Conn|Deno.TlsConn=port===465?await Deno.connectTls({hostname:host,port}):await Deno.connect({hostname:host,port});
 try{
  await smtp(c,[220]);await smtp(c,[250],"EHLO zune.local");
  if(port===587){await smtp(c,[220],"STARTTLS");c=await Deno.startTls(c as Deno.TcpConn,{hostname:host});await smtp(c,[250],"EHLO zune.local");}
  await smtp(c,[334],"AUTH LOGIN");await smtp(c,[334],btoa(user));await smtp(c,[235],btoa(pass));
  await smtp(c,[250],`MAIL FROM:<${fromAddr}>`);await smtp(c,[250,251],`RCPT TO:<${to}>`);await smtp(c,[354],"DATA");
  const textBody=body.replace(/\r?\n/g,"\r\n");
  const encoded=b64(textBody).match(/.{1,76}/g)?.join("\r\n")??"";
  const boundary="zune_"+crypto.randomUUID().replace(/-/g,"");
  const htmlEncoded=b64(html).match(/.{1,76}/g)?.join("\r\n")??"";
  const msg=[`From: ${from}`,`To: <${to}>`,`Subject: =?UTF-8?B?${b64(subject)}?=`,`Message-ID: <${crypto.randomUUID()}@zune.local>`,"MIME-Version: 1.0",`Content-Type: multipart/alternative; boundary="${boundary}"`,"",`--${boundary}`,"Content-Type: text/plain; charset=UTF-8","Content-Transfer-Encoding: base64","",encoded,`--${boundary}`,"Content-Type: text/html; charset=UTF-8","Content-Transfer-Encoding: base64","",htmlEncoded,`--${boundary}--`,".",""].join("\r\n");
  await write(c,msg);await smtp(c,[250]);await smtp(c,[221],"QUIT");
 }finally{try{c.close()}catch{}}
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"}});
 if(req.method!=="POST")return json({error:"POST required"},405);
 try{
  const authHeader=req.headers.get("Authorization")||"";
  const token=authHeader.startsWith("Bearer ")?authHeader.slice(7):"";
  const cronToken=req.headers.get("x-zune-cron-token")||"";
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default;
  if(!url||!service)return json({error:"Server configuration incomplete"},503);
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  if(cronToken){
   const {data:valid,error:ve}=await admin.rpc("verify_zune_notification_cron_token",{candidate:cronToken});
   if(ve||valid!==true)return json({error:"Invalid internal scheduler token"},401);
  }else{
   if(!token)return json({error:"Authentication required"},401);
   if(!anon)return json({error:"Server configuration incomplete"},503);
   const auth=createClient(url,anon,{global:{headers:{Authorization:authHeader}},auth:{persistSession:false,autoRefreshToken:false}});
   const {data:{user},error:uerr}=await auth.auth.getUser(token);
   if(uerr||!user)return json({error:"Invalid session"},401);
   const {data:profile}=await auth.from("profiles").select("role,account_status,removed_at").eq("id",user.id).maybeSingle();
   if(profile?.role!=="admin"||profile.removed_at||(profile.account_status&&profile.account_status!=="active"))return json({error:"Admin only"},403);
  }
  const {data:settings,error:se}=await admin.from("notification_channel_settings").select("channel,enabled");
  if(se)throw se;
  const enabled=new Set((settings||[]).filter(x=>x.enabled).map(x=>x.channel));
  const {data:items,error}=await admin.from("notification_outbox").select("id,campaign_id,type_id,user_id,channel,locale,payload,attempts,max_attempts,dedupe_key").eq("status","queued").lte("next_attempt_at",new Date().toISOString()).order("created_at").limit(20);
  if(error)throw error;
  let sent=0,failed=0,skipped=0;
  for(const item of (items||[]) as Outbox[]){
   const claim=await admin.from("notification_outbox").update({status:"sending"}).eq("id",item.id).eq("status","queued").select("id,user_id").maybeSingle();
   if(claim.error||!claim.data)continue;
   const recipientId=claim.data.user_id as string|null;
   if(item.campaign_id){
    const {error:campaignStartError}=await admin.from("notification_campaigns").update({status:"sending",started_at:new Date().toISOString()}).eq("id",item.campaign_id).in("status",["scheduled","queued"]);
    if(campaignStartError)throw campaignStartError;
   }
   if(!recipientId){
    const {error:cancelError}=await admin.from("notification_outbox").update({status:"cancelled",last_error_code:"RECIPIENT_ACCOUNT_DELETED",last_error_message:"Recipient account was permanently deleted.",updated_at:new Date().toISOString()}).eq("id",item.id).eq("status","sending");
    if(cancelError)throw cancelError;
    const {error:cancelLogError}=await admin.from("notification_delivery_logs").insert({outbox_id:item.id,attempt:item.attempts+1,channel:item.channel,provider:"account-deleted",status:"skipped",error_code:"RECIPIENT_ACCOUNT_DELETED",error_message:"Recipient account was permanently deleted.",response_metadata:{worker:"zune-notification-worker"}});
    if(cancelLogError)console.error("delivery cancellation log write failed",cancelLogError.message);
    skipped++;
    continue;
   }
   const attempt=item.attempts+1;let status:"sent"|"failed"|"retry_scheduled"|"skipped"="sent";let provider="database";let errCode:string|null=null;let errMessage:string|null=null;
   try{
    if(!enabled.has(item.channel)){status="skipped";provider="channel-settings";}
    else {
     const {data:prefRow,error:prefError}=await admin.from("privacy_preferences").select("preferences").eq("user_id",recipientId).maybeSingle();
     if(prefError)throw prefError;
     const accountPrefs=(prefRow?.preferences as Record<string,any>|null)?.account_notifications||{};
     let typeKey=String(item.payload?.notification_type||item.payload?.event_key||item.payload?.type_key||"").toLowerCase();
     let typePriority="";
     if(!typeKey&&item.type_id){
      const {data:typeRow,error:typeError}=await admin.from("notification_types").select("type_key,priority").eq("id",item.type_id).maybeSingle();
      if(typeError)throw typeError;
      typeKey=String(typeRow?.type_key||"").toLowerCase();typePriority=String(typeRow?.priority||"");
     }else if(item.type_id){
      const {data:typeRow,error:typeError}=await admin.from("notification_types").select("priority").eq("id",item.type_id).maybeSingle();
      if(typeError)throw typeError;typePriority=String(typeRow?.priority||"");
     }
     const essential=typeKey.startsWith("security_")||["account_locked","account_email_changed","account_password_changed","account_password_reset"].includes(typeKey)||typePriority==="critical";
     const channelEnabled=accountPrefs.channels?.[item.channel]!==false;
     let topic:string|null=null;
     if(typeKey.startsWith("order")||["seller_new_order","seller_order_cancelled"].includes(typeKey)||typeKey.startsWith("driver_delivery_"))topic="orders";
     else if(typeKey.startsWith("payment")||typeKey.startsWith("wallet")||typeKey.startsWith("withdrawal")||typeKey.startsWith("refund"))topic="wallet";
     else if(typeKey.startsWith("product_update")||typeKey.startsWith("service_update"))topic="product_updates";
     else if(typeKey.startsWith("marketing")||typeKey.startsWith("promotion")||typeKey.startsWith("offer")||typeKey.startsWith("campaign"))topic="marketing";
     const topicEnabled=!topic||accountPrefs.topics?.[topic]!==false;
     if(!essential&&(!channelEnabled||!topicEnabled)){status="skipped";provider="user-preferences";}
     else if(item.channel==="email"){
     provider="gmail-smtp";
     const {data:profileData,error:pe}=await admin.from("profiles").select("email").eq("id",item.user_id).maybeSingle();
     if(pe||!profileData?.email)throw Error("RECIPIENT_EMAIL_MISSING");
     const p=item.payload||{};
     const useSwahili=String(item.locale||"en").toLowerCase().startsWith("sw");
     let templateKey=String(p.event_key||p.template_key||p.type_key||"");
     if(!templateKey&&item.type_id){
      const {data:typeRow}=await admin.from("notification_types").select("type_key").eq("id",item.type_id).maybeSingle();
      templateKey=String(typeRow?.type_key||"");
     }
     let savedTemplate:null|Record<string,unknown>=null;
     if(templateKey){
      const {data:typeRow}=await admin.from("notification_types").select("id").eq("type_key",templateKey).maybeSingle();
      if(typeRow?.id){
       const {data:templateRow}=await admin.from("notification_templates").select("subject,title,body,html_body,action_label,action_url").eq("type_id",typeRow.id).eq("channel","email").eq("locale",useSwahili?"sw":"en").eq("status","published").order("version",{ascending:false}).limit(1).maybeSingle();
       savedTemplate=templateRow||null;
      }
     }
     const rendered=renderZuneEmail({eventKey:templateKey,locale:item.locale,payload:p,template:savedTemplate});
     await sendEmail(profileData.email,rendered.subject,rendered.text,rendered.html);
    }else if(item.channel==="push"){
     provider="zune-push-trigger";
     const p=item.payload||{};
     const {error:ie}=await admin.from("notifications").insert({user_id:recipientId,type:"broadcast",title_sw:String(p.title_sw||p.title_en||"ZUNE"),title_en:String(p.title_en||p.title_sw||"ZUNE"),body_sw:String(p.body_sw||p.body_en||""),body_en:String(p.body_en||p.body_sw||""),action_url:typeof p.action_url==="string"?p.action_url:null,data:{campaign_id:item.campaign_id,dedupe_key:item.dedupe_key,priority:p.priority||"normal",outbox_id:item.id}});
     if(ie)throw ie;
    }else if(item.channel==="in_app"){
     provider="in-app";
     const p=item.payload||{};
     const {data:existing,error:lookupError}=await admin.from("notifications").select("id").eq("user_id",recipientId).contains("data",{outbox_id:item.id}).maybeSingle();
     if(lookupError)throw lookupError;
     if(!existing){
      const {error:insertError}=await admin.from("notifications").insert({
       user_id:recipientId,type:"broadcast",
       title_sw:String(p.title_sw||p.title_en||"ZUNE"),
       title_en:String(p.title_en||p.title_sw||"ZUNE"),
       body_sw:String(p.body_sw||p.body_en||""),
       body_en:String(p.body_en||p.body_sw||""),
       action_url:typeof p.action_url==="string"?p.action_url:null,
       data:{campaign_id:item.campaign_id,dedupe_key:item.dedupe_key,priority:p.priority||"normal",outbox_id:item.id,skip_push:p.skip_push===true}
      });
      if(insertError)throw insertError;
     }
    }
   }
   }catch(e){status=attempt>=item.max_attempts?"failed":"retry_scheduled";errCode=e instanceof Error?e.message.slice(0,100):"DELIVERY_ERROR";errMessage=errCode;}
   if(status==="sent"||status==="skipped"){
    const {error:ue}=await admin.from("notification_outbox").update({status:status==="sent"?"sent":"cancelled",attempts:attempt,sent_at:status==="sent"?new Date().toISOString():null,last_error_code:null,last_error_message:null}).eq("id",item.id);
    if(ue)throw ue;
    if(status==="sent")sent++;else skipped++;
   }else{
    const delay=Math.min(3600,Math.pow(2,attempt)*30);
    const next=new Date(Date.now()+delay*1000).toISOString();
    const terminal=status==="failed";
    const {error:ue}=await admin.from("notification_outbox").update({status:terminal?"dead_letter":"queued",attempts:attempt,next_attempt_at:next,last_error_code:errCode,last_error_message:errMessage}).eq("id",item.id);
    if(ue)throw ue;failed++;
   }
   const {error:le}=await admin.from("notification_delivery_logs").insert({outbox_id:item.id,attempt,channel:item.channel,provider,status, error_code:errCode,error_message:errMessage,response_metadata:{worker:"zune-notification-worker"}});
   if(le)console.error("delivery log write failed",le.message);
  }
  const touchedCampaignIds=[...new Set((items||[]).map(x=>x.campaign_id).filter(Boolean))] as string[];
  for(const campaignId of touchedCampaignIds){
   const {data:campaignRows,error:campaignRowsError}=await admin.from("notification_outbox").select("status").eq("campaign_id",campaignId);
   if(campaignRowsError)throw campaignRowsError;
   const states=(campaignRows||[]).map(x=>String(x.status));
   if(states.length&&!states.some(x=>x==="queued"||x==="sending")){
    const terminalFailure=states.some(x=>x==="failed"||x==="dead_letter");
    const {error:campaignUpdateError}=await admin.from("notification_campaigns").update({
     status:terminalFailure?"failed":"completed",
     completed_at:new Date().toISOString()
    }).eq("id",campaignId).in("status",["queued","sending"]);
    if(campaignUpdateError)throw campaignUpdateError;
   }
  }
  const {data:remaining}=await admin.from("notification_outbox").select("campaign_id,status").not("campaign_id","is",null).in("status",["queued","sending"]);
  const campaignIds=[...new Set((remaining||[]).map(x=>x.campaign_id).filter(Boolean))];
  return json({ok:true,processed:sent+failed+skipped,sent,failed,skipped,remaining_campaigns:campaignIds.length});
 }catch(e){console.error("notification worker error",e instanceof Error?e.message:"unknown");return json({error:"Notification worker failed"},500);}
});