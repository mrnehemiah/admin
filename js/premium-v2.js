/* ZUNE PREMIUM ADMIN — sidebar collapse only. Navigation icons are owned by navigation-icons.js. */
(() => {
  'use strict';
  const body=document.body;
  const toggle=document.getElementById('sidebarCollapseBtn');
  const key='zune_admin_sidebar_collapsed_v2';
  const setCollapsed=value=>{
    body.classList.toggle('zune-sidebar-collapsed',!!value);
    if(toggle){
      const label=toggle.querySelector('.collapse-label');
      if(label) label.textContent=value?'Panua menyu':'Kunja menyu';
      toggle.setAttribute('aria-expanded',String(!value));
      toggle.innerHTML=`<span>${value?'⟫':'⟪'}</span><span class="collapse-label">${value?'Panua menyu':'Kunja menyu'}</span>`;
    }
    try{localStorage.setItem(key,value?'1':'0');}catch(_){}
  };
  let saved=false;
  try{saved=localStorage.getItem(key)==='1';}catch(_){}
  if(window.matchMedia('(min-width: 761px)').matches)setCollapsed(saved);
  toggle?.addEventListener('click',()=>setCollapsed(!body.classList.contains('zune-sidebar-collapsed')));
  document.querySelectorAll('button.icon-btn').forEach(button=>{
    if(!button.getAttribute('aria-label'))button.setAttribute('aria-label',button.title||'Kitendo');
  });
})();