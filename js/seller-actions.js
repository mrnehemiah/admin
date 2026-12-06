(() => {
  'use strict';
  const A=()=>window.ZUNE_ACTIONS, ui=()=>window.ZUNE_LAYOUT, S=()=>window.ZUNE_SELLERS;
  const find=id=>S()?.cache.find(x=>String(x.id)===String(id));
  const name=s=>s.store_name||s.full_name||s.email||s.id;
  const current=()=>find(window.ZUNE_SELECTED_SELLER_ID);
  const afterChange=async(id,leaveDetails=false)=>{
    await S().load();
    if(leaveDetails&&window.ZUNE_ROUTER?.current==='seller-details')window.ZUNE_ROUTER.show('sellers');
    else if(!leaveDetails){const s=find(id),el=document.getElementById('sellerDetailsStatus');if(s&&el)el.textContent=s.account_status||'active';}
  };
  function setStatus(s,status){
    const verb=status==='active'?'Restore':'Suspend';
    A().confirm({title:`${verb} seller`,message:`${verb}: ${name(s)}. Andika sababu.`,confirmText:verb,
      fn:async reason=>{
        const result=await A().rpc('admin_set_user_status',{target_user_id:s.id,new_status:status,action_reason:reason});
        if(!result?.success)throw new Error('Backend haikuthibitisha mabadiliko ya hali ya Seller.');
        ui().toast('Hali ya seller imebadilishwa.','success');await afterChange(s.id);
      }});
  }
  function demote(s){
    A().confirm({title:'Ondoa Seller Role',message:`${name(s)} atarudishwa kuwa Buyer tu ikiwa hana bidhaa, historia ya orders, disputes zilizo wazi au salio la wallet. Hakuna rekodi itakayofutwa. Andika sababu.`,confirmText:'Ondoa Role',
      fn:async reason=>{
        const result=await A().rpc('admin_change_user_role',{p_user_id:s.id,p_new_role:'buyer',p_reason:reason});
        if(!result?.success)throw new Error('Backend haikuthibitisha kuondolewa kwa Seller role.');
        ui().toast('Seller role imeondolewa.','success');await afterChange(s.id,true);
      }});
  }
  function removeSeller(s){
    A().confirm({
      title:'Ondoa kabisa Seller',
      message:`Akaunti ya ${name(s)} itawekewa hali ya removed na haitaweza kuingia ZUNE. Andika DELETE kuthibitisha. Hii HAIFUTI Auth user, duka, bidhaa, orders, malipo, seller allocations, wallet au driver payout history.`,
      confirmText:'Ondoa Seller',
      requireDelete:true,
      fn:async reason=>{
        const result=await A().rpc('zune_admin_remove_seller',{p_seller_id:s.id,p_removal_type:'permanent',p_reason:reason});
        if(!result?.success)throw new Error('Backend haikuthibitisha kuondolewa kwa Seller.');
        ui().toast('Seller ameondolewa kwenye access ya ZUNE; historia yake imehifadhiwa.','success');
        await afterChange(s.id,true);
      }
    });
  }
  function grantBadge(s){
    if(s.is_verified){ui().toast('Seller tayari ana Verified Badge.','info');return;}
    A().confirm({title:'Toa Verified Badge',message:`Toa badge kwa: ${name(s)}. Andika sababu.`,confirmText:'Verify Seller',
      fn:async reason=>{const result=await A().rpc('admin_set_badge',{p_user_id:s.id,p_grant:true,p_reason:reason});if(!result?.ok)throw new Error('Backend haikuthibitisha Verified Badge.');ui().toast('Verified Badge imetolewa.','success');await afterChange(s.id);window.ZUNE_BADGES?.loadVerified();}});
  }
  document.addEventListener('DOMContentLoaded',()=>{
    document.getElementById('sellersTableBody')?.addEventListener('click',e=>{
      const b=e.target.closest('[data-seller-act]');if(!b)return;const s=find(b.dataset.id);if(!s)return;
      ({suspend:()=>setStatus(s,'suspended'),restore:()=>setStatus(s,'active'),demote:()=>demote(s)})[b.dataset.sellerAct]?.();
    });
    document.getElementById('suspendSellerBtn')?.addEventListener('click',()=>{const s=current();if(s)setStatus(s,'suspended');});
    document.getElementById('verifySellerBtn')?.addEventListener('click',()=>{const s=current();if(s)grantBadge(s);});
    document.getElementById('blockSellerBtn')?.addEventListener('click',()=>{const s=current();if(s)demote(s);});
    document.getElementById('deleteSellerBtn')?.addEventListener('click',()=>{const s=current();if(s)removeSeller(s);});
  });
})();
