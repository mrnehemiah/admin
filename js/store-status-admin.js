(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const db = () => window.zuneSupabase;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  let rows = [];
  let loaded = false;
  let busy = false;
  const date = value => value ? new Date(value).toLocaleString('sw-TZ') : '—';
  const live = row => row.is_active && new Date(row.expires_at).getTime() > Date.now();

  async function load() {
    if (busy || !db()) return;
    busy = true;
    const body = $('#storeStatusesAdminBody');
    if (body) body.innerHTML = '<tr><td colspan="10" class="empty-state">Inapakia Store Status…</td></tr>';
    try {
      if (window.ZUNE_AUTH_READY) await window.ZUNE_AUTH_READY;
      const result = await db().from('zune_store_statuses')
        .select('id,store_id,owner_id,media_url,media_type,caption,target_product_id,created_at,expires_at,is_active')
        .order('created_at', {ascending:false}).limit(300);
      if (result.error) throw result.error;
      rows = result.data || [];
      const storeIds = [...new Set(rows.map(x => x.store_id).filter(Boolean))];
      const [storesResult, viewsResult, likesResult, commentsResult] = await Promise.all([
        storeIds.length ? db().from('stores').select('id,store_name,verification_status').in('id', storeIds) : Promise.resolve({data:[],error:null}),
        rows.length ? db().from('zune_store_status_views').select('status_id').in('status_id', rows.map(x=>x.id)) : Promise.resolve({data:[],error:null}),
        rows.length ? db().from('zune_status_likes').select('status_id').in('status_id', rows.map(x=>x.id)) : Promise.resolve({data:[],error:null}),
        rows.length ? db().from('zune_status_comments').select('status_id').in('status_id', rows.map(x=>x.id)) : Promise.resolve({data:[],error:null})
      ]);
      if (storesResult.error) throw storesResult.error;
      const stores = Object.fromEntries((storesResult.data||[]).map(x=>[x.id,x]));
      const tally = list => (list||[]).reduce((map,item)=>{map[item.status_id]=(map[item.status_id]||0)+1;return map;},{});
      const views=tally(viewsResult.data), likes=tally(likesResult.data), comments=tally(commentsResult.data);
      rows = rows.map(x=>({...x,store_name:stores[x.store_id]?.store_name||'Duka lisilojulikana',verification_status:stores[x.store_id]?.verification_status||'unverified',views:views[x.id]||0,likes:likes[x.id]||0,comments:comments[x.id]||0}));
      $('#adminStoreStatusTotal').textContent=String(rows.length);
      $('#adminStoreStatusLive').textContent=String(rows.filter(live).length);
      $('#adminStoreStatusHidden').textContent=String(rows.filter(x=>!x.is_active).length);
      $('#adminStoreStatusExpired').textContent=String(rows.filter(x=>new Date(x.expires_at).getTime()<=Date.now()).length);
      loaded=true;
      render();
    } catch (error) {
      console.error('Store Status Admin:',error);
      if(body) body.innerHTML='<tr><td colspan="10" class="empty-state">Imeshindikana kupakia: '+esc(error.message||error)+'</td></tr>';
    } finally { busy=false; }
  }

  function render() {
    const body=$('#storeStatusesAdminBody'); if(!body)return;
    const query=($('#storeStatusSearch')?.value||'').trim().toLowerCase();
    const filter=$('#storeStatusFilter')?.value||'all';
    const filtered=rows.filter(row=>{
      const status=live(row)?'live':!row.is_active?'hidden':'expired';
      return (filter==='all'||filter===status) && [row.store_name,row.caption,row.media_type].some(v=>String(v||'').toLowerCase().includes(query));
    });
    body.replaceChildren();
    if(!filtered.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=10;td.className='empty-state';td.textContent=loaded?'Hakuna Status zinazolingana na utafutaji.':'Hakuna data.';tr.append(td);body.append(tr);return;}
    filtered.forEach(row=>{
      const tr=document.createElement('tr');
      const values=[row.store_name,row.caption||'—',row.media_type,date(row.created_at),date(row.expires_at),row.views,row.likes,row.comments,live(row)?'Hai':!row.is_active?'Imefichwa':'Imeisha muda'];
      values.forEach((value,index)=>{const td=document.createElement('td');td.textContent=String(value);if(index===1)td.className='status-caption-cell';tr.append(td);});
      const action=document.createElement('td');
      const button=document.createElement('button');
      button.type='button';button.className=row.is_active?'warning-btn':'secondary-btn';
      button.textContent=row.is_active?'Ficha Status':'Rejesha Status';
      button.addEventListener('click',()=>moderate(row));
      action.append(button);tr.append(action);body.append(tr);
    });
  }

  async function moderate(row) {
    const next=!row.is_active;
    const reason=window.prompt(next?'Sababu ya kurejesha Status hii:':'Sababu ya kuificha Status hii:');
    if(reason===null)return;
    if(reason.trim().length<5){window.alert('Andika sababu yenye angalau herufi 5.');return;}
    const button=[...document.querySelectorAll('#storeStatusesAdminBody button')].find(x=>x.closest('tr')?.textContent.includes(row.store_name));
    if(button)button.disabled=true;
    try{
      const result=await db().from('zune_store_statuses').update({is_active:next}).eq('id',row.id).select('id,is_active').maybeSingle();
      if(result.error)throw result.error;
      if(!result.data)throw new Error('Hakuna rekodi iliyobadilishwa. Hakikisha ruhusa za Admin na session.');
      await window.ZUNE_CORE?.audit(next?'store_status_reactivated':'store_status_hidden','zune_store_statuses',row.id,reason.trim(),{store_id:row.store_id,media_type:row.media_type});
      window.ZUNE_LAYOUT?.toast(next?'Status imerejeshwa.':'Status imefichwa.','success');
      await load();
    }catch(error){console.error(error);window.ZUNE_LAYOUT?.toast('Imeshindikana: '+(error.message||error),'error');if(button)button.disabled=false;}
  }

  document.addEventListener('DOMContentLoaded',()=>{
    $('#refreshStoreStatuses')?.addEventListener('click',load);
    $('#storeStatusSearch')?.addEventListener('input',render);
    $('#storeStatusFilter')?.addEventListener('change',render);
    document.addEventListener('zune:page-changed',event=>{if(event.detail?.page==='store-statuses')load();});
    document.addEventListener('zune:admin-refresh',()=>{if(location.hash==='#store-statuses')load();});
    if(location.hash==='#store-statuses')load();
  });
})();