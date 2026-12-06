(() => {
  'use strict';
  const ui=()=>window.ZUNE_LAYOUT, db=()=>window.ZUNE_CORE.db();
  let busy=false;
  async function rpc(name,args={}){if(window.ZUNE_AUTH_READY)await window.ZUNE_AUTH_READY;const {data,error}=await db().rpc(name,args);if(error)throw error;return data;}
  // Shared confirmation: uses the existing modal (reason required, min 5 chars, blocks double submit).
  function confirm({title,message,confirmText,fn,reason='',requireDelete=false}){
    ui().openModal({title,message,confirmText,requireDelete,onConfirm:async r=>{
      if(r.length<5)throw new Error('Sababu lazima iwe na angalau herufi 5.');
      if(busy)return;busy=true;try{await fn(r);}finally{busy=false;}
    }});
    const el=document.getElementById('adminActionReason');if(el&&reason)el.value=reason;
  }
  function csvCell(v){let s=v==null?'':String(v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
  function downloadCsv(name,rows){
    const blob=new Blob(['\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\n')],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`${name}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  let excelLoader=null;
  function loadExcelJS(){if(window.ExcelJS)return Promise.resolve(window.ExcelJS);if(excelLoader)return excelLoader;excelLoader=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';s.async=true;s.onload=()=>window.ExcelJS?resolve(window.ExcelJS):reject(new Error('Excel library haikupatikana.'));s.onerror=()=>reject(new Error('Imeshindikana kupakia Excel exporter.'));document.head.appendChild(s);});return excelLoader;}
  async function downloadXlsx(name,rows){
    if(!Array.isArray(rows)||!rows.length)throw new Error('Hakuna taarifa za kusafirisha.');
    const ExcelJS=await loadExcelJS(),wb=new ExcelJS.Workbook();wb.creator='ZUNE Premium Admin';wb.company='ZUNE';wb.title=name;wb.created=new Date();
    const ws=wb.addWorksheet('Export',{views:[{state:'frozen',ySplit:1}]});
    const headers=rows[0].map((v,i)=>String(v||('Column '+(i+1))));
    ws.columns=headers.map((header,i)=>({header,key:'c'+i,width:Math.min(38,Math.max(14,header.length+8))}));
    ws.addRows(rows.slice(1).map(row=>Object.fromEntries(headers.map((h,i)=>['c'+i,row[i]??'']))));
    const navy='12372C',white='FFFFFF';const head=ws.getRow(1);head.height=30;
    head.eachCell(cell=>{cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:navy}};cell.font={name:'Aptos',bold:true,color:{argb:white},size:10};cell.alignment={vertical:'middle',wrapText:true};});
    ws.autoFilter={from:'A1',to:ws.getRow(1).getCell(headers.length).address};
    ws.eachRow((row,i)=>{if(i>1){row.height=22;row.eachCell(cell=>{cell.font={name:'Aptos',size:10,color:{argb:'24382F'}};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:i%2===0?'F2F6F3':'FFFFFF'}};cell.border={bottom:{style:'hair',color:{argb:'DCE6DF'}}};});}});
    const buffer=await wb.xlsx.writeBuffer(),blob=new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name+'.xlsx';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  window.ZUNE_ACTIONS={rpc,confirm,csvCell,downloadCsv,downloadXlsx};
})();
