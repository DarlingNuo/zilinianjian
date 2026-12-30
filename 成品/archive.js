'use strict';
// 只接受主动选择的明文副本。一个文件、工作表或会话标识对应一个独立选项。
const Archive = (() => {
  const excelMime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const headers=['时间','发送者','类型','内容','表情编号'];
  const platformName=k=>k==='dy'?'抖音':'微信';
  const stamp=t=>new Date(t).toISOString().slice(0,23).replace('T',' ').replace(/\.000$/,'');
  function workbook(buf,file,platform,accept,fail){
    if(typeof XLSX==='undefined')throw Error('缺少本地表格组件，请保留 vendor 文件夹。');
    if(buf[0]!==80||buf[1]!==75)throw Error('请用未加密的 XLSX 表格，或另存为 CSV。');
    let book;
    try{book=XLSX.read(buf,{type:'array',cellFormula:false,cellHTML:false,cellText:false,cellNF:false,dense:true});}
    catch{throw Error('无法读取工作簿，请核对格式或另存为 UTF-8 CSV。');}
    for(const sheet of book.SheetNames){
      const label=file+' / '+sheet;
      try{
        const ws=book.Sheets[sheet];
        if(!ws?.['!ref'])throw Error('表格为空。');
        const range=XLSX.utils.decode_range(ws['!ref']);
        if(range.e.c-range.s.c>512 || (range.e.c-range.s.c+1)*(range.e.r-range.s.r+1)>6000000)
          throw Error('表格范围太大，请仅保留消息列或另存为 CSV。');
        const values=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:true,blankrows:false});
        const offset=values.slice(0,24).findIndex(row=>row.some(h=>BookData.timeFields.includes(BookData.norm(String(h)))));
        if(offset<0)throw Error('缺少时间列。可用「时间、发送者、类型、内容」作为表头。');
        const names=values[offset].map(v=>BookData.norm(String(v)));
        const cols=names.map((k,i)=>[k,i]).filter(([k])=>k);
        if(new Set(cols.map(([k])=>k)).size!==cols.length)throw Error('有重复的列名。');
        const rows=values.slice(offset+1).map(row=>{
          const obj=Object.create(null);
          for(const [key,i] of cols){
            const val=row[i];
            if(typeof val==='number' && BookData.timeFields.includes(key) && val>=1 && val<2958466){
              const epoch=book.Workbook?.WBProps?.date1904?Date.UTC(1904,0,1):Date.UTC(1899,11,30);
              obj[key]=stamp(epoch+Math.round(val*86400000));
            }else obj[key]=val;
          }
          return obj;
        });
        const data=BookData.read(JSON.stringify(rows),'json',platform);
        for(const s of data.sessions) s.format='Excel';
        accept(data,label,'');
      }catch(e){fail(label,e.message);}
    }
  }
  async function input(files,platform){
    const sessions=[],errors=[];
    const accept=(data,file,encoding)=>{for(const s of data.sessions) sessions.push({...s,file,encoding});};
    const fail=(file,msg)=>errors.push(file+' · '+msg);
    for(const file of files){
      const ext=file.name.split('.').pop().toLowerCase();
      try {
        if(!['txt','csv','tsv','json','jsonl','ndjson','xlsx'].includes(ext))
          throw Error('请选 TXT、CSV、JSON 或 XLSX 文件，不能读取数据库、压缩包和截图。');
        const buf=new Uint8Array(await file.arrayBuffer());
        if(ext==='xlsx'){workbook(buf,file.name,platform,accept,fail);continue;}
        let encoding=buf[0]===255&&buf[1]===254?'utf-16le':buf[0]===254&&buf[1]===255?'utf-16be':'utf-8';
        let raw;
        try{raw=new TextDecoder(encoding,{fatal:true}).decode(buf);}
        catch{
          encoding='gb18030';
          try{raw=new TextDecoder(encoding,{fatal:true}).decode(buf);}
          catch{throw Error('无法识别编码，请另存为 UTF-8。');}
        }
        accept(BookData.read(raw,ext,platform),file.name,encoding.toUpperCase());
      }catch(e){fail(file.name,e.message);}
    }
    if(!sessions.length)throw Error(errors.join('\n')||'请选择聊天文件。');
    return {sessions,errors};
  }
  function records(model,selected) {
    const codes=new Map();
    return selected.map(r=>{
      const who=model.aliases[model.s.sides.get(r.who)];
      let tag='';
      if(r.kind==='sticker'&&r.tag) {
        if(!codes.has(r.tag))codes.set(r.tag,'贴纸'+(codes.size+1));
        tag=codes.get(r.tag);
      }
      const body=r.kind==='text'?r.body:'['+labels[r.kind]+(tag?'：'+tag:'')+']';
      return [stamp(r.t),who,labels[r.kind],body,tag];
    });
  }
  function html(rows,name){
    const lines=rows.map(([t,who,,body])=>`<article><header>${esc(who)} <time>${t}</time></header><div>${esc(body)}</div></article>`);
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';base-uri 'none';form-action 'none'"><title>${esc(name)}</title>
      <style>body{margin:40px auto;padding:0 22px;max-width:760px;color:#302b29;background:#fffcf6;font:16px/1.7 "Microsoft YaHei",sans-serif}h1{font:34px Georgia,SimSun,serif}header{color:#993a50;font-weight:600}time{margin-left:8px;color:#77685f;font-size:13px;font-weight:400}article{break-inside:avoid;border-top:1px solid #ded7ca;padding:15px 0;overflow-wrap:anywhere}div{white-space:pre-wrap}@media print{body{background:white;margin:8px auto}}</style></head>
      <body><h1>${esc(name)}</h1><p>${nice(rows.length)} 条 · 北京时间 · 附件只保留类型</p>${lines.join('\n')}</body></html>`;
  }
  function build(model,rows,ext){
    const data=records(model,rows);
    const name=platformName(model.data.platform)+'对话_'+rows[0].date+'_'+rows[rows.length-1].date;
    let result,mime='text/plain;charset=utf-8';
    if(ext==='xlsx'){
      if(data.some(r=>r.some(v=>v.length>32767))||data.length>=1048576)throw Error('内容超出 Excel 单元格或行数上限，建议选 JSON。');
      const book=XLSX.utils.book_new();
      const sheet=XLSX.utils.aoa_to_sheet([headers,...data]);
      sheet['!cols']=[{wch:27},{wch:14},{wch:15},{wch:72},{wch:15}];
      sheet['!autofilter']={ref:'A1:E'+(data.length+1)};
      XLSX.utils.book_append_sheet(book,sheet,'聊天记录');
      result=XLSX.write(book,{type:'array',bookType:'xlsx',compression:true});
      mime=excelMime;
    }else if(ext==='json'){
      const messages=data.map(([time,sender,type,content,stickerId])=>({time,sender,type,content,...(stickerId?{stickerId}:{})}));
      result=JSON.stringify({platform:model.data.platform,timezone:'UTC+08:00',messages},null,2);
      mime='application/json;charset=utf-8';
    }else if(ext==='csv'){
      const quote=v=>'"'+(/^[\s\uFEFF]*[=+@-]/.test(v)?"'":'')+v.replace(/"/g,'""')+'"';
      result='\ufeff'+[headers,...data].map(row=>row.map(quote).join(',')).join('\r\n');
      mime='text/csv;charset=utf-8';
    }else if(ext==='txt'){
      result='\ufeff'+data.map(([t,who,,body])=>t+' '+who+'：'+body.replace(/\r?\n/g,'\r\n    ')).join('\r\n');
    }else if(ext==='html'){
      result=html(data,name);mime='text/html;charset=utf-8';
    }else throw Error('请选择文件格式。');
    return {blob:new Blob([result],{type:mime}),filename:name+'.'+ext};
  }
  function save(output){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(output.blob);
    a.download=output.filename;
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  }
  return {input,build,save,platformName};
})();
