(() => {
  'use strict';
  const core=()=>window.ZUNE_CORE;
  const money=v=>'TSh '+Number(v||0).toLocaleString('en-TZ',{maximumFractionDigits:2});
  const number=v=>Number(v||0).toLocaleString('en-TZ');
  let lastSnapshot=null;
  let excelPromise=null;

  function range(){
    const now=new Date();
    const fromEl=document.getElementById('reportFrom'),toEl=document.getElementById('reportTo');
    let from=fromEl?.value?new Date(fromEl.value+'T00:00:00'):new Date(now);
    if(!fromEl?.value)from.setDate(from.getDate()-30);
    let to=now;
    if(toEl?.value){to=new Date(toEl.value+'T00:00:00');to.setDate(to.getDate()+1);if(to>now)to=now;}
    if(Number.isNaN(+from)||Number.isNaN(+to)||from>=to)throw new Error('Tarehe za ripoti si sahihi.');
    return {from:from.toISOString(),to:to.toISOString()};
  }
  const metricsFor=d=>[
    ['Watumiaji wapya',d.users_new_period,'count'],
    ['Seller wapya',d.sellers_new_period,'count'],
    ['Bidhaa mpya',d.products_new_period,'count'],
    ['Oda zote za kipindi',d.orders_period,'count'],
    ['Oda zilizokamilika',d.orders_completed_period,'count'],
    ['Oda zilizofutwa',d.orders_cancelled_period,'count'],
    ['Thamani ya oda zilizokamilika',d.gross_completed_orders_period_tzs,'money'],
    ['Commission iliyoandikwa kwenye oda zilizokamilika',d.commission_completed_orders_period_tzs,'money'],
    ['Malipo yaliyorekodiwa paid',d.payments_paid_period_tzs,'money'],
    ['Ada za verification zilizolipwa',d.verification_payments_paid_period_tzs,'money'],
    ['Wallet liabilities',d.wallet_liabilities_tzs,'money'],
    ['Withdrawals zinazosubiri',d.withdrawals_pending,'count'],
    ['Kiasi cha withdrawals kinachosubiri',d.withdrawals_pending_tzs,'money'],
    ['Malipo ya dereva yaliyothibitishwa',d.driver_payouts_paid_period_tzs,'money'],
    ['Disputes zilizo wazi',d.disputes_open,'count'],
    ['Delivery payouts zilizo hold',d.deliveries_payout_on_hold,'count'],
    ['AI errors (siku 30)',d.ai_errors_30d,'count']
  ];
  function render(data,windowRange){
    lastSnapshot={data,windowRange};
    core().setText('reportOrders',number(data.orders_period));
    core().setText('reportSales',money(data.gross_completed_orders_period_tzs));
    core().setText('reportCommission',money(data.commission_completed_orders_period_tzs));
    core().setText('totalCommission',money(data.commission_completed_orders_period_tzs));
    core().setText('totalRevenue',money(data.gross_completed_orders_period_tzs));
    core().setText('statSales',money(data.payments_paid_period_tzs));

    const el=document.getElementById('reportsContent');if(!el)return;
    el.replaceChildren();
    const controls=document.createElement('div');controls.className='table-toolbar';
    controls.innerHTML='<label>Kuanzia <input id="reportFrom" type="date"></label><label>Mpaka <input id="reportTo" type="date"></label><button class="secondary-btn" id="refreshReportsBtn" type="button">Sasisha ripoti</button>';
    const grid=document.createElement('div');grid.className='reports-grid';
    metricsFor(data).forEach(([label,value,type])=>{
      const card=document.createElement('article');card.className='panel';
      const title=document.createElement('p');title.className='muted';title.textContent=label;
      const strong=document.createElement('strong');strong.textContent=type==='money'?money(value):number(value);
      card.append(title,strong);grid.appendChild(card);
    });
    const note=document.createElement('p');note.className='notice-box';
    note.textContent='Muhimu: thamani ya oda zilizokamilika na commission iliyoandikwa kwenye oda si uthibitisho wa fedha zilizopokelewa. Malipo paid, ada za verification, wallet liabilities na driver payouts zinaonyeshwa kama vipimo tofauti kutoka vyanzo vyake.';
    const exportBtn=document.createElement('button');exportBtn.className='primary-btn';exportBtn.type='button';exportBtn.textContent='Pakua Excel ya kitaalamu (.xlsx)';exportBtn.onclick=exportSnapshot;
    el.append(controls,grid,note,exportBtn);
    const from=document.getElementById('reportFrom'),to=document.getElementById('reportTo');
    from.value=windowRange.from.slice(0,10);const now=new Date();const localToday=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);to.value=localToday;
    document.getElementById('refreshReportsBtn').onclick=load;
  }

  function loadExcelJS(){
    if(window.ExcelJS)return Promise.resolve(window.ExcelJS);
    if(excelPromise)return excelPromise;
    excelPromise=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
      script.async=true;
      script.onload=()=>window.ExcelJS?resolve(window.ExcelJS):reject(new Error('Excel library haikupatikana.'));
      script.onerror=()=>reject(new Error('Imeshindikana kupakia Excel exporter. Angalia internet kisha ujaribu tena.'));
      document.head.appendChild(script);
    });
    return excelPromise;
  }

  function chartImage(data){
    const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=430;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#ffffff';ctx.fillRect(0,0,1200,430);
    ctx.fillStyle='#173b30';ctx.font='bold 30px Arial';ctx.fillText('ZUNE | Operational activity',48,55);
    ctx.fillStyle='#73877e';ctx.font='18px Arial';ctx.fillText('Period activity overview',48,85);
    const items=[
      ['New users',data.users_new_period],['New sellers',data.sellers_new_period],
      ['New products',data.products_new_period],['All orders',data.orders_period],
      ['Completed orders',data.orders_completed_period],['Cancelled orders',data.orders_cancelled_period]
    ];
    const max=Math.max(1,...items.map(x=>Number(x[1]||0)));
    items.forEach((item,i)=>{
      const y=130+i*46;
      ctx.fillStyle='#30483e';ctx.font='17px Arial';ctx.fillText(item[0],48,y+18);
      ctx.fillStyle='#edf1ed';ctx.fillRect(260,y,760,22);
      ctx.fillStyle='#1b8f5b';ctx.fillRect(260,y,760*(Number(item[1]||0)/max),22);
      ctx.fillStyle='#173b30';ctx.font='bold 17px Arial';ctx.fillText(number(item[1]),1040,y+18);
    });
    return canvas.toDataURL('image/png');
  }

  async function exportSnapshot(){
    if(!lastSnapshot){core().toast?.('Hakuna ripoti ya kupakua bado.','error');return;}
    const btns=[document.getElementById('exportReportsBtn'),...document.querySelectorAll('#reportsContent button')];
    btns.forEach(b=>{if(b){b.disabled=true;b.dataset.oldText=b.textContent;b.textContent='Inaandaa Excel…';}});
    try{
      const ExcelJS=await loadExcelJS();
      const {data,windowRange}=lastSnapshot;
      const rows=metricsFor(data);
      const workbook=new ExcelJS.Workbook();
      workbook.creator='ZUNE Premium Admin';
      workbook.subject='ZUNE enterprise intelligence report';
      workbook.title='ZUNE Admin Intelligence Report';
      workbook.created=new Date();
      workbook.modified=new Date();
      workbook.company='ZUNE';
      const navy='12372C',green='1B8F5B',gold='D9B66C',pale='EEF4F0',muted='64776E',white='FFFFFF';
      const summary=workbook.addWorksheet('Executive Summary',{views:[{state:'frozen',ySplit:4}]});
      summary.columns=[{width:34},{width:22},{width:4},{width:30},{width:20},{width:4},{width:28},{width:20}];
      summary.mergeCells('A1:H2');
      const title=summary.getCell('A1');title.value='ZUNE | ADMIN INTELLIGENCE REPORT';
      title.fill={type:'pattern',pattern:'solid',fgColor:{argb:navy}};
      title.font={name:'Aptos Display',size:20,bold:true,color:{argb:white}};
      title.alignment={vertical:'middle',horizontal:'left',indent:1};
      summary.getRow(1).height=28;summary.getRow(2).height=18;
      summary.mergeCells('A3:H3');
      summary.getCell('A3').value='Reporting period: '+new Date(windowRange.from).toLocaleDateString('en-GB')+' — '+new Date(windowRange.to).toLocaleDateString('en-GB');
      summary.getCell('A3').font={name:'Aptos',size:11,color:{argb:muted},italic:true};
      summary.getCell('A3').alignment={indent:1,vertical:'middle'};
      summary.mergeCells('A4:H4');
      summary.getCell('A4').value='Generated: '+new Date().toLocaleString('en-GB')+' | Confidential — Admin use only';
      summary.getCell('A4').font={name:'Aptos',size:9,color:{argb:muted}};
      summary.getCell('A4').alignment={indent:1};
      const kpis=[
        ['NEW USERS',data.users_new_period],['NEW SELLERS',data.sellers_new_period],
        ['NEW PRODUCTS',data.products_new_period],['TOTAL ORDERS',data.orders_period],
        ['COMPLETED ORDERS',data.orders_completed_period],['OPEN DISPUTES',data.disputes_open]
      ];
      const slots=[['A6','B6','A7:B8'],['D6','E6','D7:E8'],['G6','H6','G7:H8'],['A10','B10','A11:B12'],['D10','E10','D11:E12'],['G10','H10','G11:H12']];
      kpis.forEach((k,i)=>{
        const [labelCell,valueCell,merge]=slots[i];summary.mergeCells(merge);
        const lc=summary.getCell(labelCell);lc.value=k[0];lc.font={name:'Aptos',size:9,bold:true,color:{argb:muted}};
        lc.fill={type:'pattern',pattern:'solid',fgColor:{argb:pale}};lc.alignment={horizontal:'center',vertical:'middle'};
        const vc=summary.getCell(valueCell);vc.value=Number(k[1]||0);vc.numFmt='#,##0';vc.font={name:'Aptos Display',size:22,bold:true,color:{argb:navy}};
        vc.fill={type:'pattern',pattern:'solid',fgColor:{argb:pale}};vc.alignment={horizontal:'center',vertical:'middle'};
      });
      [6,10].forEach(r=>summary.getRow(r).height=22);[7,8,11,12].forEach(r=>summary.getRow(r).height=23);
      summary.mergeCells('A14:H14');summary.getCell('A14').value='ACTIVITY OVERVIEW';
      summary.getCell('A14').font={name:'Aptos',size:11,bold:true,color:{argb:white}};
      summary.getCell('A14').fill={type:'pattern',pattern:'solid',fgColor:{argb:green}};
      summary.getCell('A14').alignment={indent:1,vertical:'middle'};summary.getRow(14).height=23;
      const imageId=workbook.addImage({base64:chartImage(data),extension:'png'});
      summary.addImage(imageId,'A15:H31');
      summary.mergeCells('A33:H34');
      summary.getCell('A33').value='Financial integrity note: completed order value, recorded commission, paid payment records, verification fees, wallet liabilities and driver payouts are separate measures. They must not be interpreted as one cash-received total.';
      summary.getCell('A33').alignment={wrapText:true,vertical:'middle'};
      summary.getCell('A33').font={name:'Aptos',size:10,color:{argb:muted},italic:true};
      summary.getCell('A33').fill={type:'pattern',pattern:'solid',fgColor:{argb:pale}};
      const sheet=workbook.addWorksheet('Detailed Metrics',{views:[{state:'frozen',ySplit:1}]});
      sheet.columns=[{header:'Metric',key:'metric',width:58},{header:'Value',key:'value',width:22},{header:'Data type',key:'type',width:18}];
      sheet.addRows(rows.map(([metric,value,type])=>({metric,value:Number(value||0),type:type==='money'?'TZS currency':'Count'})));
      const header=sheet.getRow(1);header.height=28;
      header.eachCell(cell=>{cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:navy}};cell.font={name:'Aptos',bold:true,color:{argb:white},size:11};cell.alignment={vertical:'middle'};});
      sheet.autoFilter={from:'A1',to:'C'+(rows.length+1)};
      sheet.eachRow((row,index)=>{if(index>1){row.height=23;row.eachCell(cell=>{cell.font={name:'Aptos',size:10,color:{argb:'24382F'}};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:index%2===0?'F3F7F4':'FFFFFF'}};cell.border={bottom:{style:'hair',color:{argb:'DCE6DF'}}};});row.getCell(2).numFmt=row.getCell(3).value==='TZS currency'?'"TSh" #,##0.00':'#,##0';}});
      sheet.getColumn(2).alignment={horizontal:'right'};
      sheet.views=[{state:'frozen',ySplit:1}];
      const buffer=await workbook.xlsx.writeBuffer();
      const blob=new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
      const url=URL.createObjectURL(blob),a=document.createElement('a');
      a.href=url;a.download='ZUNE-Admin-Report-'+new Date(windowRange.from).toISOString().slice(0,10)+'-to-'+new Date(windowRange.to).toISOString().slice(0,10)+'.xlsx';
      document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
      core().toast?.('Excel report imetengenezwa kwa mafanikio.','success');
    }catch(e){
      console.error('ZUNE Excel export failed',e);
      core().toast?.(e.message||'Excel export imeshindikana.','error');
    }finally{
      btns.forEach(b=>{if(b){b.disabled=false;b.textContent=b.dataset.oldText||'Pakua Excel';delete b.dataset.oldText;}});
    }
  }
  async function load(){
    const c=core();if(!c)return;
    try{
      if(window.ZUNE_AUTH_READY)await window.ZUNE_AUTH_READY;
      const w=range();
      const {data,error}=await c.db().rpc('admin_intelligence_overview',{p_from:w.from,p_to:w.to});
      if(error)throw error;
      if(!data||typeof data!=='object')throw new Error('Reporting RPC haikurudisha data sahihi.');
      render(data,w);
      c.notice('reports','Ripoti zimetolewa kupitia admin_intelligence_overview. Kila aina ya fedha inaonyeshwa kando kulingana na chanzo chake.');
    }catch(e){
      c.notice('reports','Ripoti hazijapakiwa: '+(e.message||'Hitilafu ya mfumo.'));
      console.error('ZUNE reports load failed',e);
    }
  }
  document.addEventListener('DOMContentLoaded',()=>{
    document.getElementById('exportReportsBtn')?.addEventListener('click',exportSnapshot);
    load();
  });
  document.addEventListener('zune:page-changed',e=>{if(e.detail?.page==='reports')load();});
  window.ZUNE_REPORTS={load,exportSnapshot};
})();