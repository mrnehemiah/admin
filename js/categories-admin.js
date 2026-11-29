(() => {
  'use strict';
  const c=()=>window.ZUNE_CORE, ui=()=>window.ZUNE_LAYOUT, db=()=>window.zuneSupabase, $=id=>document.getElementById(id);
  let categories=[],totalProducts=0,loading=false,formBusy=false;
  const esc=v=>ui().esc(v==null?'':String(v));
  const nameOf=x=>x.name||'Category bila jina';
  const activeOf=x=>x.is_active===true;
  const byId=id=>categories.find(x=>String(x.id)===String(id));
  function descendantsOf(id){
    const ids=new Set([String(id)]);let changed=true;
    while(changed){changed=false;categories.forEach(row=>{
      if(row.parent_id&&ids.has(String(row.parent_id))&&!ids.has(String(row.id))){ids.add(String(row.id));changed=true;}
    });}
    return ids;
  }
  function categoryPath(category){
    const parts=[],seen=new Set();let row=category;
    while(row&&!seen.has(String(row.id))){
      seen.add(String(row.id));parts.unshift(nameOf(row));row=row.parent_id?byId(row.parent_id):null;
    }
    return parts.join(' / ');
  }
  function productCount(cat){return Number(cat.product_count||0);}
  function render(){
    const q=($('categoriesSearch')?.value||'').trim().toLowerCase();
    const rows=categories.filter(x=>[nameOf(x),x.slug,x.status,x.description,categoryPath(x)].some(v=>String(v||'').toLowerCase().includes(q)))
      .sort((a,b)=>categoryPath(a).localeCompare(categoryPath(b)));
    const body=$('categoriesTableBody');if(!body)return;
    body.innerHTML=rows.length?rows.map(x=>{
      const active=activeOf(x),count=productCount(x),parent=x.parent_id?byId(x.parent_id):null;
      const hasChildren=categories.some(child=>String(child.parent_id)===String(x.id));
      const parentActive=!parent||activeOf(parent);
      const state=active?'<span class="badge-pill success">Active</span>':'<span class="badge-pill warning">Soft deleted</span>';
      const actions='<div class="action-row">'+
        '<button class="secondary-btn" type="button" data-category-edit="'+esc(x.id)+'">Edit</button>'+
        '<button class="secondary-btn" type="button" data-category-view="'+esc(x.id)+'">Details</button>'+
        (active?'<button class="warning-btn" type="button" data-category-deactivate="'+esc(x.id)+'" '+(hasChildren?'disabled title="Deactivate child categories first"':'')+'>Deactivate</button>':
          '<button class="secondary-btn" type="button" data-category-restore="'+esc(x.id)+'" '+(!parentActive?'disabled title="Restore the parent category first"':'')+'>Restore</button>'+
          '<button class="danger-btn" type="button" data-category-permanent="'+esc(x.id)+'" '+(hasChildren?'disabled title="Permanently delete child categories first"':'')+'>Delete permanently</button>')+
        '</div>';
      return '<tr><td><strong>'+esc(nameOf(x))+'</strong><small style="display:block;color:var(--muted)">'+esc(parent?categoryPath(parent):'Main category')+'</small></td>'+
        '<td>'+esc(x.slug||'—')+'</td><td>'+count.toLocaleString()+'</td><td>'+state+'</td><td>'+actions+'</td></tr>';
    }).join(''):'<tr><td colspan="5" class="empty-state">Hakuna categories zinazolingana.</td></tr>';
    c().setText('categoryTotalCount',categories.length.toLocaleString());
    c().setText('categoryActiveCount',categories.filter(activeOf).length.toLocaleString());
    c().setText('categoryProductCount',totalProducts.toLocaleString());
  }
  function closeEditor(){document.getElementById('categoryEditorModal')?.remove();}
  function showDetails(cat){
    const lines=Object.entries(cat).filter(([k,v])=>v!==null&&v!==undefined&&typeof v!=='object'&&!/created_by|updated_by/i.test(k));
    const modal=document.createElement('div');modal.className='modal-backdrop show';
    modal.innerHTML='<div class="modal-card" role="dialog" aria-modal="true"><div class="modal-heading"><h3>'+esc(nameOf(cat))+'</h3><button class="icon-btn" type="button" data-close>×</button></div><div class="detail-grid">'+
      lines.map(([k,v])=>'<div><small>'+esc(k.replace(/_/g,' '))+'</small><strong>'+esc(v)+'</strong></div>').join('')+'</div></div>';
    document.body.appendChild(modal);modal.addEventListener('click',e=>{if(e.target===modal||e.target.closest('[data-close]'))modal.remove();});
  }
  function openEditor(cat=null){
    closeEditor();
    const excluded=cat?descendantsOf(cat.id):new Set();
    const parents=categories.filter(x=>activeOf(x)&&(!cat||!excluded.has(String(x.id))))
      .sort((a,b)=>categoryPath(a).localeCompare(categoryPath(b)));
    const modal=document.createElement('div');modal.id='categoryEditorModal';modal.className='modal-backdrop show';
    modal.innerHTML='<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="categoryEditorTitle"><div class="modal-heading"><h3 id="categoryEditorTitle">'+(cat?'Edit Category':'Add Category / Subcategory')+'</h3><button class="icon-btn" type="button" data-close>×</button></div>'+
      '<form id="categoryEditorForm" class="form-grid">'+
      '<label>Category name<input id="categoryNameInput" maxlength="80" minlength="2" required value="'+esc(nameOf(cat||{}))+'"></label>'+
      '<label>Slug<input id="categorySlugInput" maxlength="100" pattern="[a-z0-9]+(-[a-z0-9]+)*" required value="'+esc(cat?.slug||'')+'"></label>'+
      '<label>Parent category<select id="categoryParentInput"><option value="">Main category</option>'+parents.map(p=>'<option value="'+esc(p.id)+'" '+(String(cat?.parent_id||'')===String(p.id)?'selected':'')+'>'+esc(categoryPath(p))+'</option>').join('')+'</select><small>Unaweza kuchagua category yoyote iliyo Active ili kujenga ngazi nyingi.</small></label>'+
      '<label>Image URL (optional)<input id="categoryImageInput" type="url" maxlength="2048" value="'+esc(cat?.image_url||'')+'" placeholder="https://..."></label>'+
      '<label>Upload image (JPG, PNG, WebP, AVIF; max 5 MB)<input id="categoryImageFile" type="file" accept="image/jpeg,image/png,image/webp,image/avif"></label>'+
      (cat?.image_url?'<div class="full-width"><img src="'+esc(cat.image_url)+'" alt="Category image" style="width:96px;height:72px;object-fit:cover;border-radius:10px"></div>':'')+
      '<label>Sort order<input id="categorySortInput" type="number" min="0" max="100000" step="1" value="'+Number(cat?.sort_order||0)+'"></label>'+
      '<label class="checkbox-label"><input id="categoryActiveInput" type="checkbox" '+(cat?activeOf(cat)?'checked':'':'checked')+'> Active</label>'+
      '<div class="action-row form-actions"><button class="secondary-btn" type="button" data-close>Cancel</button><button class="primary-btn" type="submit">'+(cat?'Save changes':'Create category')+'</button></div>'+
      '<p id="categoryEditorError" class="form-error" role="alert"></p></form></div>';
    document.body.appendChild(modal);
    modal.addEventListener('click',e=>{if(e.target===modal||e.target.closest('[data-close]'))closeEditor();});
    const name=$('categoryNameInput'),slug=$('categorySlugInput');let slugTouched=!!cat?.slug;
    slug?.addEventListener('input',()=>{slugTouched=true;});
    name?.addEventListener('input',()=>{if(!slugTouched)slug.value=name.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');});
    $('categoryEditorForm')?.addEventListener('submit',async e=>{
      e.preventDefault();if(formBusy)return;
      const p_name=name.value.trim(),p_slug=slug.value.trim(),p_parent_id=$('categoryParentInput').value||null;
      let p_image_url=$('categoryImageInput').value.trim()||null;
      const p_sort_order=Number($('categorySortInput').value||0),p_is_active=$('categoryActiveInput').checked;
      const file=$('categoryImageFile').files?.[0],error=$('categoryEditorError'),button=$('categoryEditorForm').querySelector('[type="submit"]');
      if(!p_name||!p_slug){error.textContent='Jaza jina na slug sahihi.';return;}
      if(file&&(!['image/jpeg','image/png','image/webp','image/avif'].includes(file.type)||file.size>5*1024*1024)){error.textContent='Picha lazima iwe JPG, PNG, WebP au AVIF na isizidi 5 MB.';return;}
      formBusy=true;button.disabled=true;button.textContent='Saving...';error.textContent='';
      let uploadedPath=null;
      try{
        if(file){
          const {data:userData,error:userError}=await db().auth.getUser();if(userError)throw userError;
          if(!userData?.user?.id)throw new Error('Admin session haijathibitishwa.');
          const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif'})[file.type];
          const token=globalThis.crypto?.randomUUID?.()||(Date.now()+'-'+Math.random().toString(36).slice(2));
          uploadedPath='admin/'+userData.user.id+'/'+token+'.'+ext;
          const {error:uploadError}=await db().storage.from('zune-categories').upload(uploadedPath,file,{cacheControl:'3600',upsert:false,contentType:file.type});
          if(uploadError)throw uploadError;
          p_image_url=db().storage.from('zune-categories').getPublicUrl(uploadedPath).data.publicUrl;
        }
        const rpc=cat?'admin_update_category':'admin_create_category';
        const args={p_name,p_slug,p_parent_id,p_image_url,p_sort_order,p_is_active};
        if(cat)args.p_id=cat.id;
        const {data,error:rpcError}=await db().rpc(rpc,args);
        if(rpcError)throw rpcError;
        if(!data?.success)throw new Error(data?.message||'Category save failed.');
        closeEditor();ui().toast(cat?'Category updated.':'Category created.','success');await load();
      }catch(err){
        if(uploadedPath){try{await db().storage.from('zune-categories').remove([uploadedPath]);}catch(cleanupError){console.warn('Category image cleanup:',cleanupError);}}
        console.error('Category save:',err);error.textContent=err.message||'Imeshindikana kuhifadhi category.';ui().toast(error.textContent,'error');
      }finally{formBusy=false;if(button){button.disabled=false;button.textContent=cat?'Save changes':'Create category';}}
    });
  }
  async function callCategoryRpc(name,args,successMessage){
    const {data,error}=await db().rpc(name,args);if(error)throw error;
    if(!data?.success)throw new Error(data?.message||'Category action failed.');
    ui().toast(successMessage,'success');await load();
  }
  function deactivate(cat){
    ui().openModal({title:'Deactivate category',message:'Category hii itaondolewa kwenye orodha ya umma lakini taarifa zake na product links zitahifadhiwa. Kwanza hakikisha haina subcategories.',confirmText:'Deactivate',onConfirm:reason=>callCategoryRpc('admin_delete_category',{p_id:cat.id,p_reason:reason},'Category imezimwa kwa soft delete.')});
  }
  function restore(cat){
    ui().openModal({title:'Restore category',message:'Category itarudi kuwa Active. Hakikisha parent yake pia iko Active.',confirmText:'Restore',onConfirm:reason=>callCategoryRpc('admin_update_category',{p_id:cat.id,p_name:cat.name,p_slug:cat.slug,p_parent_id:cat.parent_id,p_image_url:cat.image_url,p_sort_order:cat.sort_order,p_is_active:true},'Category imerejeshwa.')});
  }
  function permanentlyDelete(cat){
    ui().openModal({title:'Permanently delete category',message:'Hatua hii haiwezi kurudishwa. Category lazima iwe Soft deleted na isiwe na subcategories. Product records zitabaki; category_id itawekwa NULL na legacy category text itahifadhiwa.',confirmText:'Delete permanently',requireDelete:true,onConfirm:reason=>callCategoryRpc('admin_permanently_delete_category',{p_id:cat.id,p_reason:reason},'Category imefutwa kabisa.')});
  }
  async function load(){
    if(loading)return;loading=true;
    const body=$('categoriesTableBody');if(body)body.innerHTML='<tr><td colspan="5" class="empty-state">Inapakia categories...</td></tr>';
    try{
      if(window.ZUNE_AUTH_READY)await window.ZUNE_AUTH_READY;
      const [categoryResult,productCount]=await Promise.all([db().rpc('admin_list_categories'),c().count('products')]);
      if(categoryResult.error)throw categoryResult.error;
      categories=Array.isArray(categoryResult.data?.categories)?categoryResult.data.categories:[];
      totalProducts=Number(productCount||0);render();
    }catch(e){if(body)body.innerHTML='<tr><td colspan="5" class="empty-state">Imeshindikana kupakia categories: '+esc(e.message||e)+'</td></tr>';console.warn('ZUNE categories load error',e);}
    finally{loading=false;}
  }
  document.addEventListener('DOMContentLoaded',()=>{
    $('categoriesSearch')?.addEventListener('input',render);
    $('refreshCategoriesBtn')?.addEventListener('click',load);
    $('addCategoryBtn')?.addEventListener('click',()=>openEditor());
    $('categoriesTableBody')?.addEventListener('click',e=>{
      const edit=e.target.closest('[data-category-edit]');if(edit){const row=byId(edit.dataset.categoryEdit);if(row)openEditor(row);return;}
      const view=e.target.closest('[data-category-view]');if(view){const row=byId(view.dataset.categoryView);if(row)showDetails(row);return;}
      const off=e.target.closest('[data-category-deactivate]');if(off){const row=byId(off.dataset.categoryDeactivate);if(row)deactivate(row);return;}
      const restoreBtn=e.target.closest('[data-category-restore]');if(restoreBtn){const row=byId(restoreBtn.dataset.categoryRestore);if(row)restore(row);return;}
      const permanent=e.target.closest('[data-category-permanent]');if(permanent){const row=byId(permanent.dataset.categoryPermanent);if(row)permanentlyDelete(row);}
    });
    load();
  });
  document.addEventListener('zune:page-changed',e=>{if(e.detail.page==='categories')load();});
  document.addEventListener('zune:admin-refresh',()=>{if(window.ZUNE_ROUTER?.current==='categories')load();});
  window.ZUNE_CATEGORIES={load};
})();