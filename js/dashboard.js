(() => {
  'use strict';
  const C=()=>window.ZUNE_CORE;
  const state={loading:false,range:'30d'};
  const money=v=>'TSh '+Number(v||0).toLocaleString('en-TZ',{maximumFractionDigits:2});
  const number=v=>Number(v||0).toLocaleString('en-TZ');
  const $=id=>document.getElementById(id);

  function dateWindow(){
    const now=new Date();let from;
    if(state.range==='all')from=new Date('1970-01-01T00:00:00.000Z');
    else if(state.range==='today')from=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    else if(state.range==='yesterday'){
      const start=new Date(now.getFullYear(),now.getMonth(),now.getDate()-1);
      const end=new Date(now.getFullYear(),now.getMonth(),now.getDate());
      return {from:start.toISOString(),to:end.toISOString()};
    }else if(state.range==='lastMonth'){
      const start=new Date(now.getFullYear(),now.getMonth()-1,1);
      const end=new Date(now.getFullYear(),now.getMonth(),1);
      return {from:start.toISOString(),to:end.toISOString()};
    }else if(state.range==='month')from=new Date(now.getFullYear(),now.getMonth(),1);
    else if(state.range==='custom'){
      const a=$('adminIntelFrom')?.value,b=$('adminIntelTo')?.value;
      if(!a||!b)throw new Error('Chagua tarehe ya mwanzo na mwisho.');
      from=new Date(a+'T00:00:00');
      const end=new Date(b+'T00:00:00');end.setDate(end.getDate()+1);
      if(Number.isNaN(+from)||Number.isNaN(+end)||from>=end)throw new Error('Tarehe ulizochagua si sahihi.');
      return {from:from.toISOString(),to:end.toISOString()};
    }else{
      const days=state.range==='7d'?7:state.range==='90d'?90:30;
      from=new Date(now);from.setDate(from.getDate()-days);
    }
    return {from:from.toISOString(),to:now.toISOString()};
  }

  function ensurePanel(){
    const section=$('dashboardPage');if(!section||section.dataset.intelligenceReady)return;
    section.dataset.intelligenceReady='1';
    const metrics=section.querySelector('.metrics-grid');
    const filter=document.createElement('div');
    filter.className='admin-intel-filter';
    filter.innerHTML=`
      <div><strong>Admin Intelligence</strong><small id="adminIntelPeriod">Takwimu za siku 30 zilizopita</small></div>
      <div class="admin-intel-controls">
        <select id="adminIntelRange" aria-label="Kipindi cha takwimu">
          <option value="today">Leo</option><option value="yesterday">Jana</option>
          <option value="7d">Siku 7</option><option value="30d" selected>Siku 30</option>
          <option value="90d">Siku 90</option><option value="month">Mwezi huu</option>
          <option value="lastMonth">Mwezi uliopita</option><option value="all">Tangu mwanzo</option>
          <option value="custom">Tarehe maalum</option>
        </select>
        <input id="adminIntelFrom" type="date" aria-label="Tarehe ya mwanzo" hidden>
        <input id="adminIntelTo" type="date" aria-label="Tarehe ya mwisho" hidden>
        <button id="adminIntelApply" type="button">Tumia</button>
        <button id="adminIntelRefresh" type="button" title="Sasisha takwimu">↻</button>
      </div>`;
    metrics?.before(filter);
    const panel=document.createElement('div');
    panel.id='adminIntelligenceMetrics';
    panel.className='admin-intel-grid';
    panel.innerHTML=`
      <article><span>Malipo yaliyorekodiwa kuwa yamelipwa</span><strong id="intelPaidPayments">—</strong><small>payments.created_at · kipindi kilichochaguliwa</small></article>
      <article><span>Verification fees zilizolipwa</span><strong id="intelVerificationRevenue">—</strong><small>verified_at au created_at · kipindi</small></article>
      <article><span>Wallet liabilities</span><strong id="intelWalletLiabilities">—</strong><small>Salio la sasa · si kipimo cha kipindi</small></article>
      <article><span>Withdrawals zinazosubiri</span><strong id="intelWithdrawals">—</strong><small id="intelWithdrawalsAmount">—</small></article>
      <article><span>Deliveries zinazosafirishwa</span><strong id="intelDeliveries">—</strong><small>Hali ya sasa · si kipimo cha kipindi</small></article>
      <article><span>Delivery payouts zimesimamishwa</span><strong id="intelPayoutHolds">—</strong><small>Hali ya sasa · payout on hold</small></article>
      <article><span>Security alerts (siku 7)</span><strong id="intelSecurityAlerts">—</strong><small>Matukio ya siku 7 zilizopita</small></article>
      <article><span>AI errors (siku 30)</span><strong id="intelAiErrors">—</strong><small id="intelAiUsage">—</small></article>
      <article><span>Public tables bila RLS</span><strong id="intelRlsDisabled">—</strong><small id="intelRlsCoverage">—</small></article>
      <article><span>Public SECURITY DEFINER RPCs</span><strong id="intelPublicRpc">—</strong><small>Functions zinazoweza kuitwa na anon</small></article>
      <article><span>Authenticated SECURITY DEFINER RPCs</span><strong id="intelAuthenticatedDefiner">—</strong><small>Review internal Admin/owner guards</small></article>
      <article><span>Admin audit events (siku 7)</span><strong id="intelAuditEvents">—</strong><small>Matukio yaliyorekodiwa</small></article>
      <article><span>Admin Mkuu accounts</span><strong id="intelAdminCount">—</strong><small id="intelAdminInvariant">—</small></article>
      <article><span>Watumiaji wapya</span><strong id="intelNewUsers">—</strong><small>created_at ndani ya kipindi</small></article>
      <article><span>Seller wapya</span><strong id="intelNewSellers">—</strong><small>Akaunti za vendor · created_at ndani ya kipindi</small></article>
      <article><span>Maombi ya verification</span><strong id="intelPendingVerification">—</strong><small>Hali ya sasa · si kipimo cha kipindi</small></article>
      <article><span>Oda za kipindi</span><strong id="intelPeriodOrders">—</strong><small id="intelOrderOutcomes">—</small></article>
      <article><span>Malipo ya dereva</span><strong id="intelDriverPayouts">—</strong><small>paid_at ndani ya kipindi</small></article>
      <article><span>System health</span><strong id="intelHealthStatus">—</strong><small id="intelHealthDetail">Hakuna health check iliyorekodiwa</small></article>
      <article><span>Backup status</span><strong id="intelBackupStatus">—</strong><small id="intelBackupDetail">Hakuna backup log iliyorekodiwa</small></article>`;
    filter.after(panel);
    const note=document.createElement('p');note.className='admin-intel-footnote';
    note.id='adminIntelFootnote';
    note.textContent='Msingi wa tarehe: oda na commission hapa huchujwa kwa orders.created_at, kisha status=completed; si tarehe ya kukamilika. Payments hutumia payments.created_at; verification hutumia verified_at au created_at. Wallet, withdrawals, delivery na health ni hali/rekodi za sasa; Security ni siku 7 na AI ni siku 30.';
    panel.after(note);
    const findings=document.createElement('section');
    findings.id='adminSecurityFindings';
    findings.className='admin-security-findings';
    findings.innerHTML='<div><strong>Security findings za ukaguzi</strong><p>Orodha hii inaonyesha maeneo ya kuchunguza; RLS bila policy huzuia ufikiaji wa kawaida, si ushahidi wa data kuvuja.</p></div><div class="finding-columns"><div><b>RLS OFF tables</b><ul id="intelRlsOffList"><li>Inapakia…</li></ul></div><div><b>RLS enabled, no policy</b><ul id="intelRlsNoPolicyList"><li>Inapakia…</li></ul></div><div><b>Anon SECURITY DEFINER RPCs</b><ul id="intelAnonRpcList"><li>Inapakia…</li></ul></div></div>';
    note.after(findings);
    const risk=document.createElement('section');
    risk.id='adminOperationalRisk';
    risk.className='admin-operational-risk';
    risk.setAttribute('aria-live','polite');
    risk.innerHTML='<div class="risk-head"><div><strong>Operational Risk Intelligence</strong><p>Alama ya uchambuzi inayotokana na security events, RLS, disputes, payout holds, AI errors, health na backup logs.</p></div><div class="risk-score"><strong id="intelRiskScore">—</strong><span id="intelRiskLevel">Inasubiri data</span></div></div><div id="intelRiskFactors" class="risk-factors"><p>Inapakia tathmini…</p></div><small class="risk-disclaimer">Alama hii ni kiashiria cha uendeshaji tu; si hukumu ya udanganyifu na haichukui hatua za moja kwa moja kwenye akaunti, oda au fedha.</small>';
    findings.after(risk);

    const charts=document.createElement('section');
    charts.id='adminExecutiveCharts';
    charts.className='admin-executive-charts';
    charts.innerHTML='<div class="executive-charts-heading"><div><strong>Executive Performance Intelligence</strong><p>Muonekano wa mwenendo wa biashara, fedha na shughuli kwa kutumia rekodi halisi za kipindi ulichochagua.</p></div><small id="intelChartUpdated">Inasubiri data...</small></div><div class="executive-chart-grid"><article class="executive-chart-card"><h3>Ukuaji na matokeo ya kipindi</h3><div id="intelTrendChart" class="intel-chart-list">Inasubiri data...</div></article><article class="executive-chart-card"><h3>Muhtasari wa fedha</h3><div id="intelFinanceChart" class="intel-chart-list">Inasubiri data...</div><small class="executive-chart-note">Kila kipimo kina chanzo tofauti; wallet liability si mapato, na order value si cash iliyopokelewa.</small></article><article class="executive-chart-card"><h3>Mzigo wa shughuli</h3><div id="intelOperationsChart" class="intel-chart-list">Inasubiri data...</div></article></div>';
    risk.after(charts);

    const style=document.createElement('style');
    style.textContent=`
      .admin-intel-filter{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;margin:0 0 14px;padding:14px 16px;border:1px solid var(--line);border-radius:14px;background:#102c24}
      .admin-intel-filter>div:first-child{display:grid;gap:4px}.admin-intel-filter strong{font:800 14px Manrope;color:var(--gold-2)}.admin-intel-filter small{font-size:10px;color:var(--muted)}
      .admin-intel-controls{display:flex;gap:7px;align-items:center;flex-wrap:wrap}.admin-intel-controls select,.admin-intel-controls input{min-height:35px;max-width:150px;border:1px solid var(--line);border-radius:8px;background:#081e18;color:var(--text);padding:7px 9px;font-size:10px}
      .admin-intel-controls button{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:35px;border:1px solid var(--line);border-radius:8px;background:#d9b66c18;color:var(--gold-2);padding:7px 12px;font-size:10px;font-weight:800}
      .admin-intel-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:11px;margin:0 0 12px}
      .admin-intel-grid article{min-width:0;padding:14px 15px;border:1px solid var(--line);border-radius:13px;background:linear-gradient(145deg,#112e26,#0d261f)}
      .admin-intel-grid article span{display:block;color:var(--muted);font-size:10px;line-height:1.45;min-height:29px}
      .admin-intel-grid article strong{display:block;margin:8px 0 5px;font:800 19px Manrope;color:var(--text);overflow-wrap:anywhere}
      .admin-intel-grid article small{font-size:9px;color:var(--muted)}
      .admin-intel-footnote{margin:0 0 12px;padding:10px 12px;border-left:3px solid var(--gold);background:#d9b66c0b;color:var(--muted);font-size:10px;line-height:1.6}
      .admin-security-findings{margin:0 0 18px;padding:15px;border:1px solid var(--line);border-radius:13px;background:#0d261f}
      .admin-security-findings>div:first-child strong{font:800 13px Manrope;color:var(--gold-2)}
      .admin-security-findings p{font-size:10px;color:var(--muted);margin:5px 0 12px}
      .finding-columns{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
      .finding-columns>div{min-width:0;padding:10px;border:1px solid var(--line);border-radius:9px;background:#102c24}
      .finding-columns b{font-size:10px;color:var(--text)}
      .finding-columns ul{margin:8px 0 0;padding-left:17px;max-height:150px;overflow:auto;color:var(--muted);font-size:10px;line-height:1.7;overflow-wrap:anywhere}
      .admin-operational-risk{margin:0 0 18px;padding:15px;border:1px solid var(--line);border-radius:13px;background:#102c24}
      .risk-head{display:flex;justify-content:space-between;gap:15px;align-items:center}
      .risk-head strong{font:800 13px Manrope;color:var(--gold-2)}
      .risk-head p{margin:5px 0 0;color:var(--muted);font-size:10px;line-height:1.5}
      .risk-score{min-width:82px;text-align:center;padding:9px;border:1px solid var(--line);border-radius:10px;background:#081e18}
      .risk-score strong{display:block;font-size:25px;color:var(--text)}
      .risk-score span{display:block;font-size:9px;text-transform:uppercase;color:var(--gold-2)}
      .risk-factors{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0}
      .risk-factors p{margin:0;color:var(--muted);font-size:10px}
      .risk-factor{padding:9px 10px;border:1px solid var(--line);border-radius:9px;background:#0d261f;color:var(--text);font-size:10px;line-height:1.5}
      .risk-factor b{display:block;margin-bottom:3px;color:var(--gold-2);font-size:9px;text-transform:uppercase}
      .risk-disclaimer{display:block;color:var(--muted);font-size:9px;line-height:1.5}

      .admin-executive-charts{margin:0 0 18px;padding:16px;border:1px solid var(--line);border-radius:14px;background:#0d261f}
      .executive-charts-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;margin-bottom:13px}
      .executive-charts-heading strong{font:800 14px Manrope;color:var(--gold-2)}
      .executive-charts-heading p{margin:5px 0 0;color:var(--muted);font-size:10px;line-height:1.6}
      .executive-charts-heading small{color:var(--muted);font-size:9px;text-align:right}
      .executive-chart-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
      .executive-chart-card{min-width:0;padding:13px;border:1px solid var(--line);border-radius:11px;background:#102c24}
      .executive-chart-card h3{margin:0 0 14px;font:700 12px Manrope;color:var(--text)}
      .intel-chart-list{display:grid;gap:12px;color:var(--muted);font-size:10px}
      .intel-chart-row{display:grid;gap:6px}
      .intel-chart-label{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}
      .intel-chart-label a{color:#c8d8ce;text-decoration:none;font-size:10px;line-height:1.4}
      .intel-chart-label a:hover,.intel-chart-label a:focus{color:var(--gold-2);text-decoration:underline}
      .intel-chart-label strong{flex:none;color:var(--text);font-size:10px;font-variant-numeric:tabular-nums}
      .intel-chart-track{height:7px;border-radius:20px;background:#ffffff12;overflow:hidden}
      .intel-chart-track span{display:block;height:100%;border-radius:20px;background:linear-gradient(90deg,#27845f,#75cda1);transition:width .25s ease}
      .executive-chart-note{display:block;margin-top:12px;color:var(--muted);font-size:9px;line-height:1.6}
      @media(max-width:900px){.finding-columns{grid-template-columns:1fr}}
      @media(max-width:560px){.risk-factors{grid-template-columns:1fr}.risk-head{align-items:flex-start}}
      @media(max-width:900px){.admin-intel-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
      @media(max-width:560px){.executive-charts-heading{display:grid}.executive-charts-heading small{text-align:left}.executive-chart-grid{grid-template-columns:1fr}.admin-intel-filter{align-items:flex-start}.admin-intel-controls{width:100%}.admin-intel-controls select,.admin-intel-controls input{flex:1;min-width:120px;max-width:none}.admin-intel-grid article{padding:12px}.admin-intel-grid article strong{font-size:17px}}
    `;
    document.head.appendChild(style);
    $('adminIntelRange')?.addEventListener('change',e=>{
      state.range=e.target.value;
      const custom=state.range==='custom';
      $('adminIntelFrom').hidden=!custom;$('adminIntelTo').hidden=!custom;
    });
    $('adminIntelApply')?.addEventListener('click',load);
    $('adminIntelRefresh')?.addEventListener('click',load);
  }

  function set(id,value){C().setText(id,value??'—');}
  function label(selector,text){const el=document.querySelector(selector);if(el)el.textContent=text;}

  function renderExecutiveCharts(data){
    const specs=[
      {
        id:'intelTrendChart',title:'Ukuaji na matokeo ya kipindi',unit:'rekodi',
        rows:[
          {label:'Oda zote',value:data.orders_period,href:'#orders'},
          {label:'Oda zilizokamilika',value:data.orders_completed_period,href:'#orders'},
          {label:'Oda zilizofutwa',value:data.orders_cancelled_period,href:'#orders'},
          {label:'Watumiaji wapya',value:data.users_new_period,href:'#users'},
          {label:'Seller wapya',value:data.sellers_new_period,href:'#sellers'}
        ],format:value=>number(value)
      },
      {
        id:'intelFinanceChart',title:'Muhtasari wa fedha (TSh)',unit:'TSh',
        rows:[
          {label:'Thamani ya oda zilizoundwa kipindi hiki na zenye status completed',value:data.gross_completed_orders_period_tzs,href:'#orders'},
          {label:'Commission (created in period, completed status)',value:data.commission_completed_orders_period_tzs,href:'#reports'},
          {label:'Malipo paid yaliyoundwa kipindi hiki',value:data.payments_paid_period_tzs,href:'#payments'},
          {label:'Wallet liabilities (current balance)',value:data.wallet_liabilities_tzs,href:'#payments'},
          {label:'Withdrawals zinazosubiri',value:data.withdrawals_pending_tzs,href:'#withdrawals'}
        ],format:value=>money(value)
      },
      {
        id:'intelOperationsChart',title:'Mzigo wa shughuli zinazosubiri',unit:'rekodi',
        rows:[
          {label:'Oda zinazosubiri',value:data.orders_pending,href:'#orders'},
          {label:'Disputes zilizo wazi',value:data.disputes_open,href:'#disputes'},
          {label:'Support tickets zilizo wazi',value:data.support_open,href:'#support-tickets'},
          {label:'Deliveries zinazosafirishwa',value:data.deliveries_in_transit,href:'#delivery-operations'},
          {label:'Delivery payouts zilizo hold',value:data.deliveries_payout_on_hold,href:'#delivery-operations'}
        ],format:value=>number(value)
      }
    ];
    specs.forEach(spec=>{
      const host=$(spec.id);if(!host)return;
      host.replaceChildren();
      const max=Math.max(0,...spec.rows.map(row=>Number(row.value)||0));
      spec.rows.forEach(item=>{
        const row=document.createElement('div');row.className='intel-chart-row';
        const top=document.createElement('div');top.className='intel-chart-label';
        const link=document.createElement('a');link.href=item.href;link.textContent=item.label;
        const value=document.createElement('strong');value.textContent=spec.format(item.value);
        top.append(link,value);
        const track=document.createElement('div');track.className='intel-chart-track';track.setAttribute('role','img');
        track.setAttribute('aria-label',item.label+': '+spec.format(item.value));
        const fill=document.createElement('span');
        const amount=Math.max(0,Number(item.value)||0);
        fill.style.width=(max>0?Math.min(100,(amount/max)*100):0)+'%';
        track.appendChild(fill);row.append(top,track);host.appendChild(row);
      });
    });
    const generated=$('intelChartUpdated');
    if(generated)generated.textContent='Chanzo: admin_intelligence_overview · '+new Date(data.generated_at||Date.now()).toLocaleString('sw-TZ');
  }

  function clearExecutiveCharts(message){
    ['intelTrendChart','intelFinanceChart','intelOperationsChart'].forEach(id=>{
      const host=$(id);if(host)host.textContent=message;
    });
    const generated=$('intelChartUpdated');if(generated)generated.textContent='Data haijathibitishwa kwa sasa.';
  }

  function render(data,security,from,to){
    set('totalUsers',number(data.users_total));set('totalSellers',number(data.sellers_total));
    set('totalOrders',number(data.orders_total));set('totalProducts',number(data.products_total));
    set('pendingApplications',number(Number(data.seller_applications_pending||0)+Number(data.verifications_pending||0)));
    const pendingBreakdown=$('pendingApplications')?.closest('.metric-card')?.querySelector('small');
    if(pendingBreakdown)pendingBreakdown.textContent='Seller: '+number(data.seller_applications_pending)+' · Verification: '+number(data.verifications_pending);
    set('pendingOrders',number(data.orders_pending));set('openDisputes',number(data.disputes_open));
    set('openComplaints',number(data.disputes_period));set('openTickets',number(data.support_open));
    set('totalRevenue',money(data.gross_completed_orders_period_tzs));
    set('totalCommission',money(data.commission_completed_orders_period_tzs));
    set('intelPaidPayments',money(data.payments_paid_period_tzs));
    set('intelVerificationRevenue',money(data.verification_payments_paid_period_tzs));
    set('intelWalletLiabilities',money(data.wallet_liabilities_tzs));
    set('intelWithdrawals',number(data.withdrawals_pending));
    set('intelWithdrawalsAmount',money(data.withdrawals_pending_tzs)+' zinazongoja hatua');
    set('intelDeliveries',number(data.deliveries_in_transit));
    set('intelPayoutHolds',number(data.deliveries_payout_on_hold));
    set('intelSecurityAlerts',number(data.security_events_critical_7d));
    set('intelAiErrors',number(data.ai_errors_30d));
    set('intelAiUsage',number(data.ai_requests_30d)+' requests · '+money(data.ai_estimated_cost_30d)+' estimated cost');
    if(security){
      set('intelRlsDisabled',number(security.public_tables_rls_disabled));
      set('intelRlsCoverage',number(security.public_tables_total)+' public tables · '+number(security.public_tables_rls_enabled_no_policy)+' RLS bila policy (hakiki grants na bypass)');
      set('intelPublicRpc',number(security.public_security_definer_anon_count));
      set('intelAuthenticatedDefiner',number(security.authenticated_security_definer_count));
      const fillFindings=(id,items,format)=>{const list=$(id);if(!list)return;list.replaceChildren();const values=Array.isArray(items)?items:[];if(!values.length){const li=document.createElement('li');li.textContent='Hakuna rekodi';list.appendChild(li);return;}values.forEach(item=>{const li=document.createElement('li');li.textContent=format(item);list.appendChild(li);});};
      fillFindings('intelRlsOffList',security.public_tables_rls_disabled_names,name=>String(name));
      fillFindings('intelRlsNoPolicyList',security.public_tables_rls_no_policy_names,name=>String(name));
      fillFindings('intelAnonRpcList',security.public_security_definer_anon_functions,item=>item.name+'('+item.arguments+')');
      const score=Math.max(0,Math.min(100,Number(security.risk_score??0)));
      set('intelRiskScore',score+'/100');
      set('intelRiskLevel',String(security.risk_level||'unknown').toUpperCase());
      const factors=$('intelRiskFactors');
      if(factors){
        factors.replaceChildren();
        const entries=Array.isArray(security.risk_factors)?security.risk_factors:[];
        if(!entries.length){const p=document.createElement('p');p.textContent='Hakuna risk factor iliyoripotiwa na vipimo vya sasa.';factors.appendChild(p);}
        entries.forEach(item=>{const card=document.createElement('div');card.className='risk-factor';const heading=document.createElement('b');heading.textContent=String(item.severity||'info')+' · '+String(item.code||'signal');const body=document.createElement('span');body.textContent=String(item.message||'Signal imegunduliwa')+(item.count!=null?' · '+number(item.count):'');card.append(heading,body);factors.appendChild(card);});
      }
      set('intelAuditEvents',number(security.admin_audit_events_7d));
      set('intelAdminCount',number(security.admin_accounts_count));
      set('intelAdminInvariant',security.single_admin_ok?'Single Admin Mkuu invariant: OK':'Single Admin Mkuu invariant: ATTENTION');
    }else{
      ['intelRlsDisabled','intelRlsCoverage','intelPublicRpc','intelAuthenticatedDefiner','intelRiskScore','intelRiskLevel','intelAuditEvents','intelAdminCount','intelAdminInvariant'].forEach(id=>set(id,'Haijapatikana'));
      ['intelRlsOffList','intelRlsNoPolicyList','intelAnonRpcList','intelRiskFactors'].forEach(id=>{const host=$(id);if(host)host.textContent='Taarifa za usalama hazijapatikana.';});
    }
    set('intelNewUsers',number(data.users_new_period));
    set('intelNewSellers',number(data.sellers_new_period));
    const sellerPeriodNote=$('intelNewSellers')?.parentElement?.querySelector('small');
    if(sellerPeriodNote)sellerPeriodNote.textContent='Akaunti za seller zilizoundwa ndani ya kipindi';
    set('intelPendingVerification',number(data.verifications_pending));
    set('intelPeriodOrders',number(data.orders_period));
    set('intelOrderOutcomes',number(data.orders_completed_period)+' completed · '+number(data.orders_cancelled_period)+' cancelled (kati ya oda zilizoundwa kipindi hiki)');
    set('intelDriverPayouts',money(data.driver_payouts_paid_period_tzs));
    const latestHealth=data.latest_health_check||{};
    set('intelHealthStatus',latestHealth.status||'Haijulikani');
    set('intelHealthDetail',latestHealth.component?(latestHealth.component+' · '+(latestHealth.latency_ms??'—')+' ms · '+new Date(latestHealth.checked_at).toLocaleString('sw-TZ')):'Hakuna health check iliyorekodiwa');
    const backup=data.latest_backup||{};
    set('intelBackupStatus',backup.status||'HAIJULIKANI');
    set('intelBackupDetail',backup.operation?(backup.operation+' · '+new Date(backup.created_at).toLocaleString('sw-TZ')+(backup.reference?' · '+backup.reference:'')):'Hakuna backup log iliyorekodiwa');
    renderExecutiveCharts(data);
    const rangeName=state.range==='today'?'Leo':state.range==='yesterday'?'Jana':state.range==='7d'?'Siku 7 zilizopita':state.range==='90d'?'Siku 90 zilizopita':state.range==='month'?'Mwezi huu':state.range==='lastMonth'?'Mwezi uliopita':state.range==='all'?'Tangu mwanzo':state.range==='custom'?'Kipindi maalum':'Siku 30 zilizopita';
    const inclusiveEnd=new Date(new Date(to).getTime()-1);
    set('adminIntelPeriod',rangeName+' · '+new Date(from).toLocaleDateString('sw-TZ')+' – '+inclusiveEnd.toLocaleDateString('sw-TZ'));
    set('adminIntelFootnote','Thamani ya oda zilizokamilika: '+money(data.gross_completed_orders_period_tzs)+'. Commission iliyoandikwa kwenye oda zilizokamilika: '+money(data.commission_completed_orders_period_tzs)+'. Hizi si uthibitisho wa fedha zilizopokelewa kwenye Admin Wallet.');
    const revenueCard=$('totalRevenue')?.closest('.metric-card');
    if(revenueCard){const spans=revenueCard.querySelectorAll('.metric-top span,small');if(spans[0])spans[0].textContent='Order value · completed status';if(spans[1])spans[1].textContent='Oda zilizoundwa ndani ya kipindi · si cash received';}
    const commissionCard=$('totalCommission')?.closest('.metric-card');
    if(commissionCard){const spans=commissionCard.querySelectorAll('.metric-top span,small');if(spans[0])spans[0].textContent='Commission · completed status';if(spans[1])spans[1].textContent='Oda zilizoundwa ndani ya kipindi · si uthibitisho wa cash';}
    const generated=new Date(data.generated_at||Date.now());
    const refresh=$('adminIntelRefresh');if(refresh){refresh.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.8-2L20 12M4 12l2.6 5a7 7 0 0 0 11.8-2"/></svg>';refresh.setAttribute('aria-label','Sasisha takwimu');refresh.title='Sasisha takwimu';}
    const status=security;
    const health=document.querySelector('#dashboardPage .security-summary');
    if(health&&status){
      const line=health.querySelector('.security-line b');
      if(line)line.textContent=status.single_admin_ok?'Admin Mkuu mmoja: IMETHIBITISHWA':'Admin Mkuu count inahitaji ukaguzi';
      const rls=health.querySelectorAll('.security-line b')[1];
      if(rls)rls.textContent=number(status.public_tables_rls_disabled||0)+' RLS OFF · '+number(status.public_tables_rls_enabled_no_policy||0)+' bila policy';
    }else if(health){
      health.querySelectorAll('.security-line b').forEach(el=>el.textContent='Haijathibitishwa');
    }
  }

  async function load(){
    if(state.loading)return;
    state.loading=true;ensurePanel();
    const btn=$('adminIntelApply');if(btn){btn.disabled=true;btn.textContent='Inapakia…';}
    try{
      if(window.ZUNE_AUTH_READY)await window.ZUNE_AUTH_READY;
      const db=C().db();if(!db)throw new Error('Supabase haijaunganishwa.');
      const windowRange=dateWindow();
      const [overviewResult,securityResult]=await Promise.allSettled([
        db.rpc('admin_intelligence_overview',{p_from:windowRange.from,p_to:windowRange.to}),
        db.rpc('admin_security_posture_overview')
      ]);
      if(overviewResult.status!=='fulfilled')throw overviewResult.reason;
      if(overviewResult.value.error)throw overviewResult.value.error;
      const data=overviewResult.value.data;
      if(!data||typeof data!=='object')throw new Error('Admin Intelligence haikurudisha muhtasari sahihi.');
      const security=securityResult.status==='fulfilled'&&!securityResult.value.error?securityResult.value.data:null;
      render(data,security,windowRange.from,windowRange.to);
      try{const recent=await C().rows('orders',8);C().setRows('recentOrdersBody',recent,[{html:r=>'<strong>'+window.ZUNE_LAYOUT.esc(r.public_order_id||r.order_number||String(r.id||'').slice(0,8).toUpperCase())+'</strong>'},{key:'status',html:r=>window.ZUNE_LAYOUT.status(r.status)},{key:'created_at',html:r=>window.ZUNE_LAYOUT.date(r.created_at)}]);}catch(e){console.warn('Recent orders haijapakiwa:',e.message);}
      try{await window.ZUNE_ACTIVITY_LOGS?.load?.();}catch(e){console.warn('Admin activity feed haijapakiwa:',e.message);}
      C().notice('dashboard',security?'Takwimu za biashara na usalama zimepakiwa. Fedha za oda, malipo yaliyorekodiwa na wallet liabilities vinaendelea kuonyeshwa tofauti.':'Takwimu za biashara zimepakiwa; taarifa za Security Posture hazikupatikana na zimewekewa alama ya kutothibitishwa.');
    }catch(e){
      ['totalUsers','totalSellers','totalOrders','totalProducts','totalRevenue','totalCommission','pendingApplications','pendingOrders','openDisputes','openTickets','intelPaidPayments','intelVerificationRevenue','intelWalletLiabilities','intelWithdrawals','intelDeliveries','intelPayoutHolds','intelSecurityAlerts','intelAiErrors','intelRlsDisabled','intelPublicRpc','intelAuthenticatedDefiner','intelAuditEvents','intelAdminCount','intelNewUsers','intelNewSellers','intelPendingVerification','intelPeriodOrders','intelDriverPayouts','intelHealthStatus','intelBackupStatus','intelRiskScore','intelRiskLevel'].forEach(id=>set(id,'—'));
      clearExecutiveCharts('Takwimu hazipatikani: '+(e.message||e));
      C().notice('dashboard','Admin Intelligence haikuweza kupakia takwimu: '+(e.message||e)+'. Hakuna makadirio ya fallback yatakayoonyeshwa.');
      console.error('Admin Intelligence load failed',e);
    }finally{
      state.loading=false;if(btn){btn.disabled=false;btn.textContent='Tumia';}const refresh=$('adminIntelRefresh');if(refresh){refresh.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.8-2L20 12M4 12l2.6 5a7 7 0 0 0 11.8-2"/></svg>';refresh.setAttribute('aria-label','Sasisha takwimu');}
    }
  }

  document.addEventListener('DOMContentLoaded',()=>{ensurePanel();load();document.addEventListener('zune:admin-refresh',load);});
  document.addEventListener('zune:page-changed',e=>{if(e.detail?.page==='dashboard')load();});
  window.ZUNE_DASHBOARD={load};
})();