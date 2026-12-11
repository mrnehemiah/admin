(() => {
  'use strict';
  const titles={dashboard:'Dashboard',users:'Watumiaji',sellers:'Seller Management','store-statuses':'Store Status Moderation','seller-applications':'Maombi ya Seller','badge-requests':'Verified Badge Requests','badge-management':'Verified Badge Management',verification:'Verification Documents',products:'Bidhaa',inventory:'Inventory Management',reviews:'Product Reviews','product-questions':'Product Q&A',categories:'Categories',orders:'Orders','delivery-pricing':'Delivery & Pricing','driver-applications':'Maombi ya Dereva','driver-list':'List ya Driver','delivery-operations':'Live Tracking',coupons:'Coupons & Promotions',announcements:'Matangazo',ads:'Ads Management',slides:'Slides Management',payments:'Payments',wallet:'Wallet',commissions:'Commissions & Seller Allocations',disputes:'Disputes & Complaints','support-tickets':'Support Tickets',reports:'Reports & Analytics','audit-logs':'Admin Audit Center','monthly-audit':'Ukaguzi wa Mwezi',security:'Security Center','danger-zone':'Danger Zone','system-health':'System Health','supabase-management':'Supabase Management',database:'Database Monitoring',backup:'Backup & Recovery',notifications:'Notifications',settings:'System Settings','template-manager':'Official Template Manager','seller-details':'Seller Details'};
  let current='dashboard';
  const sidebar=()=>document.getElementById('adminSidebar');
  function setSidebarOpen(open){
    const side=sidebar();
    side?.classList.toggle('open',!!open);
    document.getElementById('sidebarBackdrop')?.classList.toggle('show',!!open);
    document.getElementById('menuToggle')?.setAttribute('aria-expanded',String(!!open));
    document.getElementById('bottomMoreBtn')?.setAttribute('aria-expanded',String(!!open));
  }
  function show(page, updateHash=true){
    if(!Object.prototype.hasOwnProperty.call(titles,page)) page='dashboard';
    current=page;
    document.querySelectorAll('[data-section]').forEach(el=>el.classList.toggle('active',el.dataset.section===page));
    document.querySelectorAll('[data-page]').forEach(el=>{
      const active=el.dataset.page===page;
      el.classList.toggle('active',active);
      if(active) el.setAttribute('aria-current','page'); else el.removeAttribute('aria-current');
    });
    const title=document.getElementById('pageTitle');
    if(title) title.textContent=titles[page];
    document.title=`ZUNE PREMIUM ADMIN | ${titles[page]}`;
    if(updateHash && location.hash!==`#${page}`) history.pushState({page},'',`#${page}`);
    setSidebarOpen(false);
    document.dispatchEvent(new CustomEvent('zune:page-changed',{detail:{page}}));
  }
  document.addEventListener('DOMContentLoaded',()=>{
    document.addEventListener('click',event=>{
      // Finance menu links are in-page section navigation, not Admin routes.
      const financeLink=event.target.closest?.('.zune-finance-menu-grid a[href^="#"]');
      if(financeLink){
        const targetId=financeLink.getAttribute('href').slice(1);
        const target=document.getElementById(targetId);
        if(target){
          event.preventDefault();
          event.stopImmediatePropagation();
          document.querySelectorAll('.zune-finance-menu-grid a').forEach(a=>a.classList.toggle('active',a===financeLink));
          target.scrollIntoView({behavior:'smooth',block:'start'});
          target.setAttribute('tabindex','-1');
          target.focus({preventScroll:true});
        }
        return;
      }
      const link=event.target.closest?.('[data-page]');
      if(!link) return;
      const page=link.dataset.page;
      if(!Object.prototype.hasOwnProperty.call(titles,page)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      show(page);
    },true);
    window.addEventListener('hashchange',()=>show(location.hash.slice(1),false));
    window.addEventListener('popstate',()=>show(location.hash.slice(1),false));
    const toggle=()=>setSidebarOpen(!sidebar()?.classList.contains('open'));
    document.getElementById('menuToggle')?.addEventListener('click',toggle);
    document.getElementById('bottomMoreBtn')?.addEventListener('click',toggle);
    document.getElementById('sidebarBackdrop')?.addEventListener('click',()=>setSidebarOpen(false));
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&sidebar()?.classList.contains('open'))setSidebarOpen(false);});
    document.querySelectorAll('[data-seller-tab]').forEach(btn=>btn.addEventListener('click',()=>{
      const tab=btn.dataset.sellerTab;
      document.querySelectorAll('[data-seller-tab]').forEach(x=>x.classList.toggle('active',x===btn));
      document.querySelectorAll('.seller-tab-content').forEach(x=>x.classList.toggle('active',x.id===`seller${tab[0].toUpperCase()}${tab.slice(1)}Tab`));
      document.dispatchEvent(new CustomEvent('zune:seller-detail-tab',{detail:{tab}}));
    }));
    document.getElementById('backToSellersBtn')?.addEventListener('click',()=>show('sellers'));
    show(location.hash.slice(1)||'dashboard',false);
  });
  window.ZUNE_ROUTER={show,get current(){return current;},titles,setSidebarOpen};
})();