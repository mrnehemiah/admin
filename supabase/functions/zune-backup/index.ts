import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ENCRYPTION_HEX = Deno.env.get("BACKUP_ENCRYPTION_KEY") || "";
const BUCKET = "zune-encrypted-backups";
const TABLES = [
  "profiles","stores","seller_applications","products","product_categories",
  "orders","order_items","payment_transactions","payments","wallets","wallet_ledger",
  "withdrawal_requests","delivery_driver_profiles","delivery_driver_applications",
  "transaction_disputes","support_tickets","commission_rules","coupons",
  "verification_applications","zune_reels","zune_reel_comments","zune_reel_likes",
  "zune_store_statuses","zune_home_slides","admin_settings","admin_announcements"
];
const admin = createClient(URL, SERVICE_KEY, { auth: { persistSession:false, autoRefreshToken:false } });
const json = (body: unknown, status=200) => new Response(JSON.stringify(body), {status,headers:{"content-type":"application/json","cache-control":"no-store"}});
const hexBytes = (hex:string) => { if(!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("BACKUP_ENCRYPTION_KEY lazima iwe hex yenye herufi 64 (32 bytes)."); return new Uint8Array(hex.match(/.{2}/g)!.map(x=>parseInt(x,16))); };
const digest = async (data:Uint8Array) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data))).map(x=>x.toString(16).padStart(2,"0")).join("");
async function encrypt(payload:Uint8Array){const key=await crypto.subtle.importKey("raw",hexBytes(ENCRYPTION_HEX),{name:"AES-GCM"},false,["encrypt"]);const iv=crypto.getRandomValues(new Uint8Array(12));const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv},key,payload));const packed=new Uint8Array(iv.length+ciphertext.length);packed.set(iv);packed.set(ciphertext,iv.length);return packed;}
async function decrypt(packed:Uint8Array){const key=await crypto.subtle.importKey("raw",hexBytes(ENCRYPTION_HEX),{name:"AES-GCM"},false,["decrypt"]);return new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:packed.slice(0,12)},key,packed.slice(12)));}
async function isAdmin(req:Request){const auth=req.headers.get("Authorization")||"";if(!auth.startsWith("Bearer "))return null;const token=auth.slice(7);const {data:{user},error}=await admin.auth.getUser(token);if(error||!user)return null;const scoped=createClient(URL,ANON_KEY,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});const [adminCheck,sessionCheck]=await Promise.all([scoped.rpc("zune_is_admin"),scoped.rpc("zune_current_session_valid")]);if(adminCheck.error||sessionCheck.error||adminCheck.data!==true||sessionCheck.data!==true)return null;return user;}
async function log(operation:string,status:string,reference:string|null,details:Record<string,unknown>,userId:string|null){await admin.from("backup_recovery_logs").insert({operation,status,reference,details,performed_by:userId});}
async function ensureBucket(){const {data}=await admin.storage.getBucket(BUCKET);if(!data){const {error}=await admin.storage.createBucket(BUCKET,{public:false,fileSizeLimit:52428800,allowedMimeTypes:["application/octet-stream"]});if(error&&!/already exists/i.test(error.message))throw error;}}
Deno.serve(async(req)=>{
  if(req.method!=="POST")return json({ok:false,error:"Method not allowed"},405);
  let body:Record<string,unknown>={};
  try{body=await req.json();}catch{return json({ok:false,error:"Invalid JSON body."},400);}
  const action=String(body.action||"");
  let user=await isAdmin(req);
  if(!user && action==="scheduled_create"){
    const supplied=req.headers.get("x-zune-cron-secret")||"";
    if(!supplied)return json({ok:false,error:"Scheduled backup authorization required."},403);
    const {data,error}=await admin.rpc("zune_verify_backup_cron_secret",{p_secret:supplied});
    if(error||data!==true)return json({ok:false,error:"Scheduled backup authorization failed."},403);
  }else if(!user){
    return json({ok:false,error:"Admin authorization required"},403);
  }
  try{
    if(action==="list"){
      const {data,error}=await admin.from("backup_recovery_logs").select("id,operation,status,reference,details,performed_by,created_at").order("created_at",{ascending:false}).limit(100);
      if(error)throw error;return json({ok:true,backups:data||[]});
    }
    if(action==="create"||action==="scheduled_create"){
      const scheduled=action==="scheduled_create";
      const reason=String(body.reason||(scheduled?"Automatic daily backup":"")).trim();
      if(!scheduled&&(reason.length<5||reason.length>200))return json({ok:false,error:"Sababu lazima iwe herufi 5–200."},400);
      await ensureBucket();
      const backupId=crypto.randomUUID();const path=`${scheduled?"scheduled":"manual"}/${new Date().toISOString().slice(0,10)}/${backupId}.zbackup`;
      const started=Date.now();const snapshot:Record<string,unknown>={format:"zune-logical-backup-v1",created_at:new Date().toISOString(),project_ref:URL.split("//")[1].split(".")[0],tables:{}};
      const counts:Record<string,number>={};
      for(const table of TABLES){let offset=0;const all:unknown[]=[];while(true){const {data,error}=await admin.from(table).select("*").range(offset,offset+499);if(error)throw new Error(`Table ${table}: ${error.message}`);const batch=data||[];all.push(...batch);if(batch.length<500)break;offset+=500;if(all.length>100000)throw new Error(`Table ${table} limezidi kikomo cha rekodi 100,000; backup imesitishwa.`);} (snapshot.tables as Record<string,unknown>)[table]=all;counts[table]=all.length;}
      const raw=new TextEncoder().encode(JSON.stringify(snapshot));if(raw.byteLength>45*1024*1024)throw new Error("Backup imezidi kikomo cha 45MB kwa snapshot moja.");
      const checksum=await digest(raw);const encrypted=await encrypt(raw);
      const {error:uploadError}=await admin.storage.from(BUCKET).upload(path,encrypted,{contentType:"application/octet-stream",upsert:false});
      if(uploadError)throw uploadError;
      await log(scheduled?"scheduled_backup":"manual_backup","completed",backupId,{path,reason,checksum,bytes:encrypted.byteLength,plain_bytes:raw.byteLength,table_counts:counts,encryption:"AES-256-GCM",duration_ms:Date.now()-started,format:"zune-logical-backup-v1"},user?.id??null);
      return json({ok:true,backup_id:backupId,backup_type:scheduled?"scheduled":"manual",table_counts:counts,bytes:encrypted.byteLength,checksum});
    }
    if(action==="verify"){
      const id=String(body.backup_id||"");if(!/^[0-9a-f-]{36}$/i.test(id))return json({ok:false,error:"Backup ID si sahihi."},400);
      const {data:record,error}=await admin.from("backup_recovery_logs").select("id,status,reference,details").eq("reference",id).in("operation",["manual_backup","scheduled_backup"]).maybeSingle();if(error)throw error;if(!record||record.status!=="completed")return json({ok:false,error:"Backup haijapatikana au haijakamilika."},404);
      const path=String(record.details?.path||"");if(!/^(manual|scheduled)\//.test(path))throw new Error("Backup path si halali.");
      const {data:blob,error:downloadError}=await admin.storage.from(BUCKET).download(path);if(downloadError||!blob)throw downloadError||new Error("Backup object haipo.");
      const packed=new Uint8Array(await blob.arrayBuffer());const raw=await decrypt(packed);const checksum=await digest(raw);if(checksum!==record.details?.checksum)throw new Error("Checksum haifanani; backup inaweza kuwa imeharibika.");
      const parsed=JSON.parse(new TextDecoder().decode(raw));if(parsed.format!=="zune-logical-backup-v1"||!parsed.tables)throw new Error("Backup format si sahihi.");
      await log("backup_integrity_check","completed",id,{path,checksum,verified_tables:Object.keys(parsed.tables).length,verified_at:new Date().toISOString()},user?.id??null);
      return json({ok:true,backup_id:id,checksum,verified_tables:Object.keys(parsed.tables).length});
    }
    return json({ok:false,error:"Action haijaruhusiwa."},400);
  }catch(error){
    const message=error instanceof Error?error.message:"Unexpected backup error";
    try{await log("backup_operation","failed",null,{error:message,action},user?.id??null);}catch{}
    return json({ok:false,error:message},500);
  }
});
