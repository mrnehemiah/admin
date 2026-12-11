/* ZUNE Premium Admin — one authoritative icon renderer for all navigation. */
(function () {
  "use strict";
  var byPage = {
    dashboard:"layout-dashboard", users:"users", sellers:"store",
    "seller-applications":"user-round-plus", "badge-requests":"badge-check",
    "badge-management":"shield-check", verification:"file-check",
    products:"package", inventory:"boxes", reviews:"star", "product-questions":"messages-square",
    categories:"tags", orders:"shopping-bag", "delivery-pricing":"truck",
    "driver-applications":"user-round-check", "driver-list":"users-round",
    "delivery-operations":"map-pinned", coupons:"ticket-percent",
    announcements:"megaphone", ads:"megaphone", slides:"images",
    payments:"credit-card", wallet:"wallet", disputes:"scale",
    "support-tickets":"headset", "template-manager":"layout-template",
    reports:"chart-no-axes-combined", "audit-logs":"clipboard-list",
    "monthly-audit":"calendar-check", security:"shield-check",
    "danger-zone":"shield-alert", "system-health":"activity",
    "supabase-management":"database", database:"database",
    backup:"hard-drive-download", notifications:"bell", settings:"settings"
  };
  var byLabel = [
    [/reels management/i,"film"],[/live tracking/i,"map-pinned"],
    [/ads management/i,"megaphone"],[/product card customization/i,"sliders-horizontal"],
    [/template manager/i,"layout-template"],[/danger zone/i,"shield-alert"],
    [/supabase management/i,"database"],[/icon studio/i,"palette"],
    [/maombi ya dereva|driver applications/i,"user-round-check"],
    [/list ya driver|driver list/i,"users-round"],
    [/search command center/i,"search"]
  ];
  function iconFor(link) {
    var page=link.getAttribute("data-page");if(page&&byPage[page])return byPage[page];
    var label=(link.textContent||"").trim();for(var i=0;i<byLabel.length;i++)if(byLabel[i][0].test(label))return byLabel[i][1];return "circle-help";
  }
  function render() {
    var nav=document.querySelector(".side-nav");
    if(nav&&!nav.querySelector('[data-search-command-center]')){
      var cap=document.createElement("p");cap.className="nav-caption";cap.textContent="INTELLIGENCE";
      var link=document.createElement("a");link.className="nav-link";link.href="pages/search-command-center.html";link.setAttribute("data-search-command-center","");
      link.innerHTML='<span class="nav-icon"></span> Search Command Center';nav.append(cap,link);
    }
    document.querySelectorAll(".side-nav .nav-link").forEach(function(link){
      var holder=link.querySelector(".nav-icon");if(!holder)return;holder.replaceChildren();
      var node=document.createElement("i");node.setAttribute("data-lucide",iconFor(link));node.setAttribute("aria-hidden","true");holder.appendChild(node);
    });
    var bottom={dashboard:"house",orders:"shopping-bag",sellers:"store",payments:"credit-card"};
    document.querySelectorAll(".bottom-nav [data-page], .bottom-nav #bottomMoreBtn").forEach(function(link){
      var holder=link.querySelector("span"),name=link.id==="bottomMoreBtn"?"menu":(bottom[link.getAttribute("data-page")]||"circle-help");if(!holder)return;
      holder.replaceChildren();var node=document.createElement("i");node.setAttribute("data-lucide",name);node.setAttribute("aria-hidden","true");holder.appendChild(node);
    });
    if(window.lucide&&typeof window.lucide.createIcons==="function")window.lucide.createIcons({attrs:{"stroke-width":1.9}});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",render,{once:true});else render();
})();