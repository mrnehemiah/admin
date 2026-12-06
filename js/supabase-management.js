/* Loads the Enterprise Supabase workspace after the existing Admin shell is ready. */
(() => {
  'use strict';
  const load = () => {
    if (document.querySelector('script[data-supabase-enterprise]')) return;
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = 'css/supabase-management-enterprise.css?v=20261206-1';
    document.head.appendChild(style);
    const script = document.createElement('script');
    script.src = 'js/supabase-management-enterprise.js?v=20261206-1';
    script.defer = true;
    script.dataset.supabaseEnterprise = '1';
    document.body.appendChild(script);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load, {once:true});
  else load();
})();
