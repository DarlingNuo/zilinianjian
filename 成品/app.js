'use strict';
const $ = id=>document.getElementById(id);
let state=null, draft=null, busy=false, seq=0;
let platform='wx',sessions=[],importErrors=[];
const defaults=(p='wx')=>({
  keywords:['早安','晚安','哈哈','抱抱','想你','谢谢','辛苦','到家','好呀','明天见'],
  trend:p==='dy'?['好笑','喜欢','一起','收藏']:['吃饭','一起吃','好饿','好吃'],
  food:['奶茶','咖啡','火锅','蛋糕','烤肉','草莓','面包','饺子']
});
function message(txt='',error=false){
  $('notice').hidden=!txt;$('notice').className=error?'error':'';
  $('notice').textContent=txt;
}
function openModal(title,html) {
  $('dialogBody').innerHTML=`<h2 id="dialogTitle">${title}</h2>${html}`;
  if(!$('modal').open)$('modal').showModal();
  $('modal').scrollTop=0;
}
function closeModal(){
  $('modal').close();
  $('dialogBody').replaceChildren();
}
function help(){
  openModal('怎样准备聊天副本？',`
  <p>先选微信或抖音，导入你有权使用的聊天副本。这里没有账号登录入口，不能读取客户端、备份包、数据库或截图。</p>
  <h3>怎么准备记录？</h3>
  <p>微信可使用已有的明文副本，包括含 session 和 messages 的 WeFlow 风格 JSON。微信的迁移和备份用于在微信内查看或恢复。</p>
  <p>抖音可在「我 → ≡ → 设置 → 个人信息管理」查看能否申请下载。请先确认所得文件含有私信正文、发送者和完整时间，平台提供的范围可能不同。也可以按下方格式整理你自己可见的记录。</p>
  <p>支持同时选择多个文件。不同文件、工作表和会话分别列出，一次生成一段对话的年报。调整页可换会话和限定日期。导出记录会另存明文，PDF 保存的是统计年报。</p>
  <h3>粘贴或 TXT</h3><pre>2025-01-03 09:18 小舟：早安
2025-01-03 09:20 叶子：早呀
小舟 2025-01-03 09:21
[图片]</pre>
  <p>每条都要有年月日和时间。也支持时间、姓名在首行，正文另起一行。多行长文本优先使用 CSV 或 JSON。</p>
  <h3>CSV 或 Excel (.xlsx) 表格</h3><p>可另加「会话」列拆分联系人。抖音作品卡片的类型请填「作品分享」。表格建议将时间列设为日期时间或文本。</p><pre>时间,发送者,内容,类型
2025-01-03 09:18,小舟,早安,文本
2025-01-03 09:20,叶子,[图片],图片</pre>
  <h3>JSON 消息数组</h3><pre>[{"time":"2025-01-03 09:18","sender":"小舟","content":"早安"},
 {"time":"2025-01-03 09:20","sender":"叶子","content":"[图片]"}]</pre>
  <p>也能识别 messages、data.list、CreateTime、IsSender 和 StrContent 等字段。建议 UTF-8，文件也可尝试识别 GB18030 与带字节标记的 UTF-16。无时区视为北京时间，Unix 秒、毫秒与带时区的时间先换算。</p>
  <h3>隐私和计数</h3><p>不联网，不保存到浏览器存储。发言者超过两位时，请选出要统计的两人。表情符号按出现次数，关键词按含词消息条数，日历按所选年份。缺失时间或发送者的记录会跳过。不合并重复消息。清空或刷新后手记也会消失。更多字段和口径见同目录的使用说明。</p>
  <button class="primary wide" data-do="close">知道了</button>`);
}
function tab(paste) {
  for(const b of document.querySelectorAll('.tabs button'))b.setAttribute('aria-pressed',String((b.dataset.do==='pasteTab')===paste));
  $('fileEntry').hidden=paste;$('pasteEntry').hidden=!paste;
  message();if(paste)$('paste').focus();
}
function issues(data){
  return Object.entries(data.ignored).filter(([,n])=>n).map(([k,n])=>BookData.issueNames[k]+' '+nice(n)).join('，')||'未发现需要排除的记录';
}
function fresh(data,demo){
  const pair=data.names.length>2?['','']:[data.names[0],data.names[1]||''];
  return {data,demo,pair,from:'',to:'',aliases:demo?['青禾','云舟']:['A','B'],year:'',reveal:demo,
    events:demo?[{start:'2025-02-14',name:'窗边的雪',id:++seq},{start:'2025-05-20',name:'一起逛花市',id:++seq},{start:'2025-10-02',end:'2025-10-05',name:'海边骑行',id:++seq}]:[],
    ...defaults(data.platform)};
}
function yearsFor(data,pair){
  return [...new Set(data.rows.filter(r=>pair.includes(r.who)).map(r=>r.year))].sort().reverse();
}
function options(years,selected){
  return years.map(y=>`<option value="${y}" ${y===selected?'selected':''}>${y} 年</option>`).join('');
}
function setBusy(flag){
  busy=flag;
  for(const b of document.querySelectorAll('#home button'))b.disabled=flag;
  $('home').setAttribute('aria-busy',String(flag));
}
function switchPlatform(key){
  platform=key;
  for(const b of document.querySelectorAll('.platforms button'))b.setAttribute('aria-pressed',String(b.dataset.do===key));
  $('dropTitle').textContent=key==='dy'?'拖放抖音私信副本到这里':'拖放微信聊天副本到这里';
  $('paste').placeholder=key==='dy'?'粘贴带时间和发送者的私信，例如\n2025-04-02 20:30 叶子：[分享作品]\n2025-04-02 20:31 小舟：好好笑':'粘贴带日期的记录，例如\n2025-03-02 09:18 小舟：早安\n2025-03-02 09:20 叶子：早安呀';
  message();
}
async function load(source,mode){
  if(busy)return;
  setBusy(true);message('正在本机整理记录…');
  await new Promise(r=>setTimeout(r,35));
  try {
    const input=mode==='file'?await Archive.input([...source],platform):
      {sessions:(mode==='demo'?demoData(platform):BookData.read(source,'',platform)).sessions,errors:[]};
    sessions=input.sessions;importErrors=input.errors;
    draft=fresh(sessions[0],mode==='demo');
    message();
    if(draft.demo) {
      draft.year=yearsFor(draft.data,draft.pair)[0];
      state=draft;draft=null;showReport();
    }else showConfirm();
  }catch(err){
    message(err.message||'无法读取，请检查输入格式。',true);
  }finally{setBusy(false);$('fileInput').value='';}
}
function sessionSelector(current){
  const el=document.createElement('select');
  el.id='session';el.setAttribute('aria-label','选择会话');
  sessions.forEach((d,i)=>{
    const parts=[d.room,d.file].filter(Boolean);
    const label=parts.join(' · ')||(current.demo?'虚构示例':'粘贴记录');
    el.append(new Option((i+1)+'　'+label+'（'+nice(d.rows.length)+' 条）',String(i),false,d===current.data));
  });
  return el;
}
function showConfirm(){
  const {data,pair,aliases,year,reveal}=draft;
  $('importer').hidden=true;
  document.querySelector('.example').hidden=true;
  $('confirm').hidden=false;
  const two=data.names.length===2;
  $('confirm').innerHTML=`<div class="confirm-top"><h2>确认${Archive.platformName(data.platform)}记录</h2><button class="link" data-do="back">重新导入</button></div>
    <div id="sourcePick" class="source-pick"><label for="session">会话 · ${sessions.length}</label></div>
    ${importErrors.length?'<details class="warning"><summary>有 '+importErrors.length+' 项未导入，点此查看</summary>'+esc(importErrors.join('\n'))+'</details>':''}
    <div class="read-count"><strong>${nice(data.rows.length)}</strong> 条有效消息 · ${nice(data.names.length)} 位发送者</div>
    <p class="muted">${esc(data.format)} ${esc(data.encoding)} · 文件或工作表内，${issues(data)}</p>
    ${two?'':`<p class="warning">${data.names.length===1?'只识别到一人，将生成单方记录，另一侧记为 0。':'请明确选两位。结果只统计他们在这份副本中的发言，不能视作两人的私聊。'}</p>`}
    <div class="selection"><span>发送者</span><span>年报代号</span>
    ${[0,1].map(i=>`<select aria-label="第 ${i+1} 位发送者" id="who${i}" ${i && data.names.length===1?'disabled':''}><option value="">${data.names.length===1?'无另一方':'请选择'}</option>${data.names.map((v,j)=>`<option value="${j}" ${v===pair[i]?'selected':''}>${esc(v)}（${nice(data.people.get(v))}）</option>`).join('')}</select>
    <input id="alias${i}" aria-label="第 ${i+1} 位代号" maxlength="8" value="${esc(aliases[i])}" placeholder="${i?'B':'A'}">`).join('')}
    </div>
    <div class="year-row"><label for="year">统计年份</label><select id="year"></select><span id="selectedRows" class="muted"></span></div>
    <details class="range" ${draft.from||draft.to?'open':''}><summary>限定日期范围（可选）</summary>
      <div class="period"><label>从<input id="rangeStart" type="date" value="${draft.from}"></label><label>至<input id="rangeEnd" type="date" value="${draft.to}"></label></div>
    </details>
    <label class="check"><input id="reveal" type="checkbox" ${reveal?'checked':''}>显示原话（词云、表情名和聊天切片）</label>
    <button class="primary wide" data-do="generate">生成年报 ${icon('right')}</button>
    <p class="privacy">默认用代号。统计时间按北京时间，保留重复消息。</p>`;
  $('sourcePick').append(sessionSelector(draft));
  updateSelection(year);
  if(innerWidth<=850)$('confirm').scrollIntoView({block:'start'});
}
function pairFromForm(){
  return [0,1].map(i=>{const v=$('who'+i).value;return v===''?'':draft.data.names[+v];});
}
function updateSelection(preferred){
  const pair=pairFromForm(),data=draft.data;
  let err=!pair[0] || (!pair[1] && data.names.length>1)?'请先选择两位发送者。':pair[0]===pair[1]?'两位发送者不能相同。':'';
  const years=err?[]:yearsFor(data,pair);
  $('year').innerHTML=options(years,preferred);
  $('year').disabled=!!err;
  if(err)$('selectedRows').textContent='';
  else countSelection();
  message(err,!!err&&pair[0]!==''&&pair[1]!=='');
}
function countSelection(reset=false){
  const pair=pairFromForm(),year=$('year').value;
  for(const el of [$('rangeStart'),$('rangeEnd')]){
    if(reset)el.value='';
    el.min=year+'-01-01';el.max=year+'-12-31';
  }
  const from=$('rangeStart').value,to=$('rangeEnd').value;
  const n=draft.data.rows.filter(r=>r.year===year&&pair.includes(r.who)&&(!from||r.date>=from)&&(!to||r.date<=to)).length;
  $('selectedRows').textContent=nice(n)+' 条';
  if(!$('rangeStart').validity.valid||!$('rangeEnd').validity.valid||from&&to&&to<from){
    message('起止日期须在所选年份内，结束日不能早于起始日。',true);return false;
  }
  message(n?'':'所选范围内没有有效消息，请调整日期。',!n);
  return n>0;
}
function generate(){
  const pair=pairFromForm();
  if(!$('year').value){updateSelection();return;}
  if(!countSelection())return;
  const aliases=[0,1].map(i=>$('alias'+i).value.trim()||(i?'B':'A'));
  if(aliases[0]===aliases[1]){message('请为两人填写不同的代号。',true);return;}
  const same=draft.pair.every((p,i)=>p===pair[i]);
  state={...draft,pair,aliases,from:$('rangeStart').value,to:$('rangeEnd').value,year:$('year').value,reveal:$('reveal').checked,...(same?{}:{events:[],...defaults(draft.data.platform)})};
  draft=null;showReport();
}
function showReport(){
  const s=state.s=BookData.summarize(state.data,state.pair,state.year,state.from,state.to);
  Chapters[7]=state.data.platform==='dy'?'作品分享':'点单词典';
  state.day=s.peak.date;state.hit=0;
  state.query=['下雪','下雨','天气','晚安','早安','好'].find(w=>s.rows.some(r=>r.kind==='text' && r.body.includes(w)))||'天气';
  $('modeTag').textContent=Archive.platformName(state.data.platform)+(state.demo?' · 虚构示例':' · 本地副本');
  $('contents').innerHTML=`<div class="year-nav"><select aria-label="年报年份" id="switchYear">${options(yearsFor(state.data,state.pair),state.year)}</select>
   <span>目 录</span></div><select aria-label="章节" id="jump">${Chapters.map((v,i)=>`<option value="${i+1}">${pad(i+1)}　${v}</option>`).join('')}</select>
   <nav>${Chapters.map((v,i)=>`<button data-do="chapter" data-page="${i+1}"><i>${pad(i+1)}</i>${v}</button>`).join('')}</nav>
   <div class="aside-more"><button class="plain" data-do="privacy">${icon('eye')}<span id="privateLabel">${state.reveal?'隐藏原话':'显示原话'}</span></button>
   <button class="plain" data-do="about">${icon('help')}统计说明</button></div>
   <button class="plain again" data-do="clear">${icon('file')}${state.demo?'导入我的记录':'重新导入'}</button>`;
  $('pages').innerHTML=renderers.map(fn=>fn()).join('');
  $('confirm').replaceChildren();$('confirm').hidden=true;$('importer').hidden=false;
  $('paste').value='';message();
  $('home').hidden=true;$('reader').hidden=false;
  $('homeTools').hidden=true;$('bookTools').hidden=false;
  window.scrollTo(0,0);updateNav();
}
function redraw(i) {
  const old=$('part'+i);
  const adjust=old.getBoundingClientRect().bottom<130;
  const height=old.offsetHeight;
  old.outerHTML=renderers[i-1]();
  if(adjust)window.scrollBy(0,$('part'+i).offsetHeight-height);
}
function updateNav(){
  if(!state || $('reader').hidden)return;
  let n=1;
  for(const p of $('pages').children) if(p.getBoundingClientRect().top<Math.min(300,innerHeight*.42)) n=Number(p.id.slice(4));
  for(const b of document.querySelectorAll('nav button'))b.classList.toggle('current',Number(b.dataset.page)===n);
  $('jump').value=n;
}
function go(i) {
  $('part'+i)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
function startOver(){
  state=draft=null;sessions=[];importErrors=[];
  document.querySelector('.example').hidden=false;
  for(const id of ['pages','contents','confirm'])$(id).replaceChildren();
  $('home').hidden=false;$('reader').hidden=true;$('confirm').hidden=true;$('importer').hidden=false;
  $('bookTools').hidden=true;$('homeTools').hidden=false;
  $('paste').value='';$('fileInput').value='';tab(false);
  window.scrollTo(0,0);
}
function clear(){
  if(state && (!state.demo || state.events.some(e=>e.user))) {
    openModal('清空本次年报？','<p>此页中的聊天记录、关键词和手记都会清除，原始文件不受影响。</p><div class="actions"><button class="outline" data-do="close">取消</button><button class="primary" data-do="reset">清空并返回</button></div>');
  } else startOver();
}
function editList(key) {
  const label={keywords:'常用词',trend:'日常话题',food:'点单词典'}[key];
  openModal('修改'+label,`<p>用中文逗号、英文逗号或换行分隔，${key==='trend'?'请填写 4 个':'填写 1 至 '+(key==='food'?8:10)+' 个'}不同的词，每个不超过 10 字。自定义词会出现在年报中。</p>
    <textarea id="editWords" aria-label="关键词" spellcheck="false" maxlength="400">${esc(state[key].join('，'))}</textarea>
    <p id="wordError" class="error" role="alert"></p><div class="actions"><button class="link" data-do="default" data-key="${key}">恢复默认</button><button class="primary" data-do="saveWords" data-key="${key}">应用</button></div>`);
}
function saveList(key){
  const terms=[...new Set($('editWords').value.split(/[,，\n]/).map(v=>v.trim()).filter(Boolean))];
  if(!terms.length || terms.some(w=>Array.from(w).length>10) || (key==='trend'?terms.length!==4:terms.length>(key==='food'?8:10))){
    $('wordError').textContent='请检查词语数量、长度以及是否有重复。';return;
  }
  state[key]=terms;closeModal();redraw({keywords:5,trend:7,food:8}[key]);
}
function eventAdd(){
  const start=$('begin').value,end=$('finish').value,name=$('eventName').value.trim();
  if(!start || !$('begin').checkValidity() || !$('finish').checkValidity() || (end && end<start) || !name) {
    $('eventError').textContent='请填写标题，日期须在本年首末记录之间，结束日不能早于起始日。';return;
  }
  state.events.push({id:++seq,start,end,name,user:true});
  redraw(10);$('begin').value=start;
}
function privacy(){
  if(!state.reveal){
    openModal('显示原话？','<p>短句词云、方括号表情名与聊天切片会显示副本中的原始文字，可能包含个人信息。此选项适用于本次年报的所有年份，打印时也会包含可见原话。</p><div class="actions"><button class="outline" data-do="close">取消</button><button class="primary" data-do="unlock">确认显示</button></div>');
  }else setPrivacy(false);
}
function setPrivacy(show){
  state.reveal=show;
  $('privateLabel').textContent=show?'隐藏原话':'显示原话';
  redraw(4);redraw(6);redraw(9);
}
function about(){
  const {s,data}=state;
  openModal('本次统计说明',`<p>当前会话共 ${nice(data.rows.length)} 条有效记录，${data.names.length} 位发送者。文件或工作表内，${issues(data)}。${data.names.length>2?'已筛选两人，不能视为两人的私聊。':''}</p>
  <p>当前时段选中 ${nice(s.rows.length)} 条。起止为 ${s.first.date} ${clock(s.first.t)} 至 ${s.last.date} ${clock(s.last.t)}（北京时间）。区间仅代表导入记录的首末时间，没有记录不代表没有联系。</p>
  <p>每条按主类型计一次，不去重。文字与引用包含纯文本中的表情符号。关键字区分大小写，按含词消息条数统计，可能包含否定句和引用。短句去首尾标点和空白，保留 2 至 7 个连续文字或数字，排除纯数字和方括号。</p>
  <p>每个可识别的表情符号、方括号名称或表情标识单独计次。贴纸编号仅在本年报中有效。通用占位符不能识别具体款式。所有自动识别均可能因导出格式而有偏差。</p>
  <button class="primary wide" data-do="close">返回年报</button>`);
}
function exportDialog(){
  const s=state.s;
  openModal('导出当前会话',`<p>${Archive.platformName(state.data.platform)} · ${alias(0)} 与 ${alias(1)}　${s.first.date} 至 ${s.last.date}。范围由年报的发送者、年份和日期决定，可在「调整」中修改。</p>
   <fieldset id="exportKinds"><legend>选择消息类型</legend>${Object.entries(s.kinds).map(([key,num])=>`<label><input type="checkbox" value="${key}" ${num?'checked':'disabled'}>${labels[key]} ${nice(num)}</label>`).join('')}</fieldset>
   <label class="format-select">文件格式<select id="exportFormat"><option value="xlsx">Excel 工作簿 (.xlsx)</option><option value="json">JSON 消息数组</option><option value="txt">纯文本 (.txt)</option><option value="csv">CSV 表格</option><option value="html">可阅读、打印的 HTML</option></select></label>
   <p>使用年报代号，媒体仅保留类型和可区分的贴纸编号。<strong>文字消息会以明文保存，即使年报已隐藏原话。</strong>正文可能含个人信息，请妥善保管。</p>
   <label class="check"><input type="checkbox" id="exportOK">我确认将选中的记录保存为本地文件</label>
   <div id="exportError" class="error" role="alert"></div>
   <div class="actions"><button class="plain" data-do="close">取消</button><button disabled class="primary" data-do="saveExport" id="saveExport">导出</button></div>`);
  $('exportKinds').addEventListener('change',updateExport);
  updateExport();
}
function chosenKinds(){
  return new Set([...$('exportKinds').querySelectorAll('input:checked')].map(e=>e.value));
}
function updateExport(){
  const n=[...chosenKinds()].reduce((n,k)=>n+state.s.kinds[k],0);
  $('saveExport').textContent='导出 '+nice(n)+' 条';
  $('saveExport').disabled=!n||!$('exportOK').checked;
  $('exportError').textContent=n?'':'请至少选择一种有记录的消息类型。';
}
function saveExport(){
  const types=chosenKinds();
  if(!$('exportOK').checked||!types.size)return;
  try{
    const records=state.s.rows.filter(r=>types.has(r.kind));
    if(!records.length)return;
    Archive.save(Archive.build(state,records,$('exportFormat').value));
    closeModal();
  }catch(e){$('exportError').textContent=e.message||'无法生成文件，请尝试其他格式。';}
}
function printing(){
  openModal('保存这一年的手记',`<p>在打印窗口中选「另存为 PDF」，建议 A4 纵向、关闭页眉页脚并开启背景图形。会保存全部十章和当前选中的聊天切片状态。</p>
  <p>${state.reveal?'<strong>原话已开启，短句、方括号表情名和聊天节选将一同保存。</strong>':'原话已隐藏。'} 代号、检索词、自定义关键词和手记标题仍会保留。请先核对可见内容。</p>
  <div class="actions">${state.reveal?button('safePrint','隐藏原话后打印'):''}<button class="primary" data-do="doPrint">打开打印窗口</button></div>`);
}
const actions = {
  wx:()=>switchPlatform('wx'),dy:()=>switchPlatform('dy'),export:exportDialog,saveExport,help,about,close:closeModal,choose:()=>$('fileInput').click(),pasteTab:()=>tab(true),fileTab:()=>tab(false),
  demo:()=>load(null,'demo'),parse:()=>load($('paste').value,'text'),generate,back:startOver,clear,
  reset:()=>{closeModal();startOver();},
  adjust:()=>{
    draft=state;$('reader').hidden=true;$('bookTools').hidden=true;$('home').hidden=false;$('homeTools').hidden=false;
    $('pages').replaceChildren();$('contents').replaceChildren();
    window.scrollTo(0,0);showConfirm();
    if(state.events.length)message('更换发送者或重新导入将清除本次手记。');
  },
  chapter:b=>go(b.dataset.page),
  day:b=>{
    $('pages').querySelector('.cells [aria-pressed="true"]')?.setAttribute('aria-pressed','false');
    state.day=b.dataset.date;b.setAttribute('aria-pressed','true');$('dayInfo').innerHTML=dayDetail(state.day);
    if(state.day>=state.s.first.date && state.day<=state.s.last.date)$('begin').value=state.day;
  },
  keywords:()=>editList('keywords'),food:()=>editList('food'),trend:()=>editList('trend'),
  default:b=>{$('editWords').value=defaults(state.data.platform)[b.dataset.key].join('，');},
  saveWords:b=>saveList(b.dataset.key),privacy,unlock:()=>{closeModal();setPrivacy(true);},
  find:()=>{const q=$('query').value.trim();if(!q){$('query').focus();$('query').placeholder='请输入关键词';return;} state.query=q;state.hit=0;redraw(9);},
  prev:()=>{state.hit--;redraw(9);},next:()=>{state.hit++;redraw(9);},
  add:eventAdd,remove:b=>{state.events=state.events.filter(e=>e.id!==Number(b.dataset.id));redraw(10);},
  print:printing,doPrint:()=>{closeModal();requestAnimationFrame(()=>window.print());},
  safePrint:()=>{setPrivacy(false);actions.doPrint();}
};
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-do]');
  if(b && !b.disabled)actions[b.dataset.do]?.(b);
});
document.addEventListener('change',e=>{
  const el=e.target;
  switch(el.id){
    case 'fileInput':if(el.files.length)load(el.files,'file');break;
    case 'session':{
      const data=sessions[+el.value];
      draft=state?.data===data?state:fresh(data,false);
      showConfirm();
      if(state?.events.length && state.data!==data)message('切换会话并生成后，将清除原会话的手记。');
      break;
    }
    case 'who0':case 'who1':$('rangeStart').value=$('rangeEnd').value='';updateSelection($('year').value);break;
    case 'year':countSelection(true);break;
    case 'rangeStart':case 'rangeEnd':countSelection();break;
    case 'exportOK':case 'exportFormat':updateExport();break;
    case 'switchYear':state.year=el.value;state.from=state.to='';showReport();break;
    case 'jump':go(el.value);break;
  }
});
document.addEventListener('keydown',e=>{
  if(e.key==='Enter' && !e.isComposing){
    if(e.target.id==='query')actions.find();
    if(e.target.id==='eventName')eventAdd();
  }
});
$('modal').addEventListener('cancel',()=>{$('dialogBody').replaceChildren();});
window.addEventListener('scroll',updateNav,{passive:true});
window.addEventListener('resize',updateNav);
document.addEventListener('dragover',e=>e.preventDefault());
document.addEventListener('drop',e=>e.preventDefault());
$('drop').addEventListener('dragover',()=>$('drop').classList.add('over'));
$('drop').addEventListener('dragleave',()=>$('drop').classList.remove('over'));
$('drop').addEventListener('drop',e=>{
  e.preventDefault();$('drop').classList.remove('over');
  load(e.dataTransfer.files,'file');
});
window.addEventListener('pageshow',e=>{if(e.persisted)startOver();});
