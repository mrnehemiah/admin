(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const state = { loading: false, range: '30d', data: null };
  const count = value => Number(value || 0).toLocaleString('en-TZ');
  const ranges = { '7d':'Siku 7 zilizopita','30d':'Siku 30 zilizopita','90d':'Siku 90 zilizopita',month:'Mwezi huu',lastMonth:'Mwezi uliopita',all:'Tangu mwanzo' };
  function windowRange() {
    const now = new Date(); let from, to = now;
    if (state.range === 'all') from = new Date('1970-01-01T00:00:00.000Z');
    else if (state.range === 'month') from = new Date(now.getFullYear(), now.getMonth(), 1);
    else if (state.range === 'lastMonth') { from = new Date(now.getFullYear(), now.getMonth()-1,1); to = new Date(now.getFullYear(),now.getMonth(),1); }
    else { from = new Date(now); from.setDate(from.getDate() - (state.range === '7d' ? 7 : state.range === '90d' ? 90 : 30)); }
    return { from: from.toISOString(), to: to.toISOString() };
  }
  async function authorize(client) {
    const { data: { session }, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!session?.user) { location.replace('../login.html?redirect=' + encodeURIComponent(location.pathname + location.search)); throw new Error('Ingia tena kwenye akaunti ya Admin.'); }
    const { data: profile, error } = await client.from('profiles').select('id,role,account_status').eq('id',session.user.id).maybeSingle();
    if (error) throw error;
    if (!profile || String(profile.role || '').toLowerCase() !== 'admin' || /blocked|suspend|disabled|removed/i.test(String(profile.account_status || ''))) {
      await client.auth.signOut(); throw new Error('Akaunti hii haina mamlaka ya Admin Mkuu.');
    }
  }
  function bar(hostId, rows) {
    const host = $(hostId); host.replaceChildren();
    const max = Math.max(0,...rows.map(row=>Number(row.value)||0));
    rows.forEach(item=>{
      const row=document.createElement('div'); row.className='si-row';
      const top=document.createElement('div'); top.className='si-row-top';
      const label=document.createElement('span'); label.textContent=item.label;
      const value=document.createElement('b'); value.textContent=count(item.value);
      top.append(label,value);
      const track=document.createElement('div'); track.className='si-track';
      const fill=document.createElement('span'); fill.style.width=(max?Math.min(100,Math.max(0,Number(item.value)||0)/max*100):0)+'%';
      track.append(fill); row.append(top,track); host.append(row);
    });
  }
  function render(data, period) {
    state.data=data;
    const pairs=[
      ['siSellers','sellers_total'],['siActive','sellers_active'],
      ['siApplicationsPending','seller_applications_pending'],['siApplicationsPeriod','seller_applications_period'],
      ['siVerifiedStores','verified_stores_total'],['siVerificationsPending','verifications_pending'],
      ['siVerifiedPeople','verified_individuals_total'],['siProducts','products_total'],['siVisibleProducts','products_visible']
    ];
    pairs.forEach(([id,key])=>$(id).textContent=count(data[key]));
    bar('siOperations',[
      {label:'Seller profiles',value:data.sellers_total},
      {label:'Seller profiles active',value:data.sellers_active},
      {label:'Seller applications pending',value:data.seller_applications_pending},
      {label:'Seller applications submitted in period',value:data.seller_applications_period},
      {label:'Products currently visible',value:data.products_visible}
    ]);
    bar('siVerification',[
      {label:'Verified active stores',value:data.verified_stores_total},
      {label:'Verified individual profiles',value:data.verified_individuals_total},
      {label:'Verification applications pending',value:data.verifications_pending}
    ]);
    $('siPeriod').textContent=ranges[state.range]+' · '+new Date(period.from).toLocaleDateString('sw-TZ')+' – '+new Date(period.to).toLocaleDateString('sw-TZ');
    $('siMeta').lastElementChild.textContent='LIVE SUPABASE · '+(data.generated_at?new Date(data.generated_at).toLocaleString('sw-TZ'):'Muda haujaripotiwa');
    $('siError').hidden=true; $('siContent').hidden=false;
  }
  async function load() {
    if(state.loading)return; state.loading=true;
    const apply=$('siApply'),refresh=$('siRefresh');
    apply.disabled=true;refresh.disabled=true;apply.textContent='Inapakia…';
    $('siContent').hidden=true;$('siError').hidden=true;$('siMeta').lastElementChild.textContent='Inapakia data kutoka Supabase…';
    try{
      const client=window.zuneSupabase;if(!client)throw new Error('Supabase haijaunganishwa.');
      await authorize(client);const period=windowRange();
      const {data,error}=await client.rpc('admin_intelligence_overview',{p_from:period.from,p_to:period.to});
      if(error)throw error;if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('RPC haikurudisha muhtasari sahihi.');
      const required=['sellers_total','sellers_active','seller_applications_pending','seller_applications_period','verified_stores_total','verifications_pending','verified_individuals_total','products_total','products_visible'];
      const missing=required.filter(key=>!Object.prototype.hasOwnProperty.call(data,key));
      if(missing.length)throw new Error('Muhtasari hauna vipimo vinavyohitajika: '+missing.join(', '));
      render(data,period);
    }catch(error){
      $('siContent').hidden=true;$('siError').hidden=false;
      $('siError').textContent='Takwimu halisi hazipatikani: '+(error.message||String(error))+'. Hakuna sample data au makadirio yatakayoonyeshwa.';
      $('siMeta').lastElementChild.textContent='DATA SOURCE UNAVAILABLE';
      console.error('Seller & Store Intelligence failed:',error);
    }finally{state.loading=false;apply.disabled=false;refresh.disabled=false;apply.textContent='Tumia';}
  }
  function exportCsv(){
    if(!state.data){$('siError').hidden=false;$('siError').textContent='Hakuna data iliyothibitishwa ya ku-export.';return;}
    const d=state.data;
    const rows=[['Metric','Value','Unit'],
      ['Seller profiles',d.sellers_total,'records'],['Active seller profiles',d.sellers_active,'records'],
      ['Pending seller applications',d.seller_applications_pending,'records'],['Seller applications in period',d.seller_applications_period,'records'],
      ['Verified active stores',d.verified_stores_total,'records'],['Pending verification applications',d.verifications_pending,'records'],
      ['Verified individual profiles',d.verified_individuals_total,'records'],['Total products',d.products_total,'records'],['Visible products',d.products_visible,'records']];
    const quote=v=>{let s=v==null?'':String(v);if(/^[=+@\-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
    const csv=rows.map(row=>row.map(quote).join(',')).join('\r\n');
    const blob=new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;
    link.download='zune-seller-store-intelligence-'+new Date().toISOString().slice(0,10)+'.csv';
    document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(url);
  }
  document.addEventListener('DOMContentLoaded',()=>{
    $('siRange').addEventListener('change',e=>{state.range=e.target.value;});
    $('siApply').addEventListener('click',load);$('siRefresh').addEventListener('click',load);$('siExport').addEventListener('click',exportCsv);load();
  });
  window.ZUNE_SELLER_STORE_INTELLIGENCE={refresh:load};
})();
