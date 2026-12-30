'use strict';
const Chapters = ['年度总览','聊天日历','聊天时钟','口头禅','常用词对照','共同表情','日常话题','点单词典','聊天切片','手记索引'];
const {pad, clock, iso, labels, dayMs} = BookData;
const nice = n=>Number(n).toLocaleString('zh-CN');
const esc = val=>String(val??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = name=>`<svg aria-hidden="true"><use href="#${name}"/></svg>`;
const dateLabel = date=>date.slice(5).replace('-','.');
const total = v=>v[0]+v[1];
const split = ([a,b])=>`<div class="split"><i style="width:${a+b?100*a/(a+b):0}%"></i></div>`;
const alias = i=>esc(state.aliases[i]);
const legend = ()=>`<div class="legend"><span class="a">${alias(0)}</span><span class="b">${alias(1)}</span></div>`;
const statRow = list=>`<div class="statrow">${list.map(([n,caption])=>`<div><b>${nice(n)}</b><span>${caption}</span></div>`).join('')}</div>`;
function comparison(nums,label=''){
  return `<div class="compare-label"><span class="a">${alias(0)}　${nice(nums[0])}</span><span>${label}</span><span class="b">${nice(nums[1])}　${alias(1)}</span></div>${split(nums)}`;
}
const note = v=>`<div class="note">${v}</div>`;
const empty = v=>`<div class="empty">${v}</div>`;
const button = (action,txt,extra='')=>`<button data-do="${action}" class="outline noprint" ${extra}>${txt}</button>`;
const privateButton = ()=>button('privacy',icon(state.reveal?'lock':'eye')+(state.reveal?'隐藏原话':'显示原话'));
function page(n,title,sub,body,foot,tools='') {
  const s=state.s;
  return `<article class="sheet sheet${n}" id="part${n}">
    <header class="folio"><span>${alias(0)} <i>♡</i> ${alias(1)}　/　${s.year}</span><span>${state.demo?'示例 · ':''}${Archive.platformName(state.data.platform)} · ${Chapters[n-1]}</span></header>
    <div class="heading"><h2>${title}</h2>${tools}</div>
    <p class="sub">${sub}</p>
    <div class="sheetbody">${body}</div>
    <footer><span>${foot}</span><span>${dateLabel(s.first.date)} – ${dateLabel(s.last.date)}　/　${pad(n)}</span></footer>
  </article>`;
}
function cover() {
  const s=state.s;
  const outsiders = state.data.names.length>2;
  const k=Object.entries(s.kinds).map(([k,n])=>[n,labels[k]]);
  const peak=`${dateLabel(s.peak.date)} 是最热闹的一天，共 ${nice(s.peak.count)} 条。`;
  const blurb = outsiders?'多发送者副本，仅选取其中两位。':!s.totals.every(Boolean)?'所选时段仅有一人发言。':'';
  const interval=state.from||state.to;
  const sub=interval?(state.from||s.year+'-01-01')+' 至 '+(state.to||s.year+'-12-31'):(state.data.platform==='dy'?'两个人的抖音私信手记':'两个人的微信聊天手记');
  return page(1,interval?'这段日子，见字如面。':'这一年，见字如面。',sub,
    `<img src="flight.svg" class="cover-art" alt="">
     <div class="hero-num">${nice(s.rows.length)}</div>
     <p class="lead">条消息，散落在 <strong>${s.days.size}</strong> 个日子里。</p>
     <p class="center muted">${s.mutual?'其中有 '+s.mutual+' 天，两个人都发了消息。':'没有找到同一天双方都发言的记录。'}</p>
     ${statRow(k)}${comparison(s.totals,'发送条数')}
     <div class="center final-line">${peak} ${blurb}</div>`,
    `末条 ${dateLabel(s.last.date)} ${clock(s.last.t)} · 源文件或表排除系统项 ${nice(state.data.ignored.system)} 条`);
}
function dayDetail(date){
  const s=state.s,d=s.days.get(date);
  if(!d) return `<strong>${dateLabel(date)}</strong>　${date<s.first.date||date>s.last.date?'在首末消息范围之外。':'副本中这一天没有记录。'}`;
  return `<strong>${dateLabel(date)}</strong>　共 ${nice(d.count)} 条，含 ${nice(d.stickers)} 条表情包。<br><span class="a">${alias(0)}　${nice(d.num[0])}</span>　　 <span class="b">${alias(1)}　${nice(d.num[1])}</span>`;
}
function calendar(){
  const s=state.s,y=+s.year;
  let grid='';
  for(let m=0;m<12;m++){
    const nt=new Date(Date.UTC(y,m+1,0)).getUTCDate();
    const start=(new Date(Date.UTC(y,m,1)).getUTCDay()+6)%7;
    let cells='';
    for(let i=1;i<=nt;i++){
      const date=`${y}-${pad(m+1)}-${pad(i)}`;
      const num=s.days.get(date)?.count||0;
      const outside = date<s.first.date||date>s.last.date;
      const level=outside?'out':num?Math.ceil(Math.sqrt(num/s.peak.count)*5):0;
      const desc=`${date}　${outside?'范围外':nice(num)+' 条'}`;
      cells+=`<button type="button" data-do="day" data-date="${date}" title="${desc}" aria-label="${desc}" aria-pressed="${date===state.day}" class="tone${level}" ${i===1?'style="grid-column:'+(start+1)+'"':''}></button>`;
    }
    grid+=`<section><div class="month"><b>${pad(m+1)} 月</b><span>${nice(s.months[m])} 条</span></div><div class="cells">${cells}</div></section>`;
  }
  const span=(Date.parse(s.last.date)-Date.parse(s.first.date))/dayMs+1;
  return page(2,`有消息的 ${s.days.size} 天。`,`首末记录之间有 ${span-s.days.size} 天未见消息，最长连续记录为 ${longest(s.days)} 天。`,
    `<div class="scale"><span>周一至周日 · 每格一天</span><div>少 ${[0,1,2,3,4,5].map(i=>`<i class="tone${i}"></i>`).join('')} 多</div></div>
     <div class="calendar">${grid}</div>${note(`<div id="dayInfo" aria-live="polite">${dayDetail(state.day)}</div>`)}`,
    '虚线在首末记录外，浅灰为区间内无记录。深浅按全年峰值缩放。');
}
function longest(days){
  let record=0,n=0,last=0;
  for(const date of days.keys()){
    const t=Date.parse(date);n=t===last+dayMs?n+1:1;record=Math.max(record,n);last=t;
  }
  return record;
}
function chart(points, mini=false){
  const high=Math.max(1,...points.flat());
  const k=Math.pow(10,Math.max(0,Math.floor(Math.log10(high))-1));
  const parts=mini?2:4, max=Math.ceil(high/(parts*k))*parts*k;
  const w=mini?320:670,h=mini?160:254, left=mini?45:60, right=w-15, bottom=h-30;
  const x=i=>left+(right-left)*i/(points.length-1), y=n=>bottom-(bottom-14)*n/max;
  const val=n=>n>=10000?+(n/10000).toFixed(2)+'万':n;
  let svg='';
  for(let i=0;i<=parts;i++){
    const v=max*i/parts;
    svg+=`<path d="M${left} ${y(v)}H${right}" stroke="#ded9cf" stroke-dasharray="4 5"/><text x="${left-8}" y="${y(v)+5}" text-anchor="end">${val(v)}</text>`;
  }
  points.forEach((p,i)=>{
    if(i%2===0 || (mini && i===11)) svg+=`<text x="${x(i)}" y="${h-6}" text-anchor="middle">${i+(mini?1:0)}</text>`;
  });
  for(const side of [0,1]){
    const color=side?'#477daa':'#277e67';
    const line=points.map((p,i)=>x(i)+','+y(p[side])).join(' ');
    if(!mini)svg+=`<polygon points="${left},${bottom} ${line} ${right},${bottom}" fill="${color}" opacity=".08"/>`;
    svg+=`<polyline fill="none" stroke="${color}" stroke-linejoin="round" stroke-width="${side?(mini?2.5:3.3):(mini?3.5:4.4)}" points="${line}"/>`;
    points.forEach((p,i)=>{
      const cx=x(i),cy=y(p[side]), r=(mini?4:5)+(p[0]===p[1]?(side?-1.3:1):0);
      const tag=side?`rect x="${cx-r}" y="${cy-r}" width="${2*r}" height="${2*r}"`:`circle cx="${cx}" cy="${cy}" r="${r+0.6}"`;
      svg+=`<${tag} stroke="#fffaf4" stroke-width="1.4" fill="${color}"><title>${i+(mini?1:0)}${mini?'月':'时'} · ${alias(0)} ${nice(p[0])} 条，${alias(1)} ${nice(p[1])} 条</title></${side?'rect':'circle'}>`;
    });
  }
  return `<svg class="chart" role="img" aria-label="${mini?'逐月':'逐小时'}发送条数折线图" viewBox="0 0 ${w} ${h}">${svg}</svg>`;
}
function hours(){
  const s=state.s;
  const rank=s.hours.map((p,i)=>[total(p),i]).filter(p=>p[0]).sort((a,b)=>b[0]-a[0]);
  const [n,h]=rank[0];
  return page(3,`${pad(h)} 点，聊天最热闹。`,`${pad(h)}:00 至 ${pad(h)}:59，合计发出 ${nice(n)} 条消息。`,
    legend()+chart(s.hours)+statRow(rank.slice(0,3).map(([count,i])=>[count,pad(i)+':00 – '+pad(i)+':59']))+
    `<h3>一天的开场和收尾</h3>${comparison(s.start,'首条 · 天')}${comparison(s.end,'末条 · 天')}`,
    '北京时间 0 至 23 时 · 按自然日统计，同一时刻按导入先后排序。');
}
// 在心形路径内给词语分配不交叠的矩形，尺寸由频次与可用空间共同决定。
function heart(words) {
  const shape='M320 508 C267 430 18 312 18 154 C18 4 215 -23 320 106 C425 -23 622 4 622 154 C622 312 373 430 320 508Z';
  const ctx=document.createElement('canvas').getContext('2d');
  const path=new Path2D(shape);
  const colors=['#a1324d','#b64f5f','#984059','#bd625c','#854652','#a2625b'];
  const boxes=[],centers=[];
  for(let y=30;y<490;y+=8)for(let x=26;x<=614;x+=8)if(ctx.isPointInPath(path,x,y))centers.push([x,y]);
  centers.sort((a,b)=>Math.hypot(a[0]-320,a[1]-211)-Math.hypot(b[0]-320,b[1]-211));
  let items='';
  for(const [idx,{word,count}] of words.slice(0,62).entries()){
    let size=Math.min(86,Math.min(100,16+66*Math.sqrt(count/words[0].count)),430/Array.from(word).length);
    place: for(;size>=15;size*=.86){
      const w=size*Array.from(word).length,dx=w/2+4,dy=size*.54+3;
      for(const [x,y] of centers){
        if(boxes.some(b=>Math.abs(b.x-x)<b.dx+dx && Math.abs(b.y-y)<b.dy+dy))continue;
        if(![[x-dx,y-dy],[x+dx,y-dy],[x-dx,y+dy],[x+dx,y+dy],[x,y-dy],[x,y+dy],[320,y-dy]].every(([a,b],i)=>i===6 && Math.abs(x-320)>dx || ctx.isPointInPath(path,a,b)))continue;
        boxes.push({x,y,dx,dy});
        items+=`<text x="${x}" y="${y+size*.35}" font-size="${size}" font-weight="${idx<6?'bold':'normal'}" textLength="${w}" lengthAdjust="spacingAndGlyphs" fill="${colors[idx%colors.length]}">${esc(word)}<title>${nice(count)} 次</title></text>`;
        break place;
      }
    }
  }
  return `<svg class="heart" viewBox="0 0 640 520" role="img" aria-label="完整短句词云"><path d="${shape}" stroke="#d5969b" stroke-width="2" stroke-dasharray="3 6" fill="#fbedeb"/><g text-anchor="middle">${items}</g></svg>`;
}
function cloud(){
  const list=state.s.phrases;
  const lengths=Array(6).fill(0);
  for(const p of list)lengths[Array.from(p.word).length-2]+=p.count;
  const max=Math.max(1,...lengths);
  const bars=`<h3>短句有多长？</h3><div class="lengths">${lengths.map((n,i)=>`<div>${i+2} 字<span><i style="width:${n*100/max}%"></i></span><b>${nice(n)}</b></div>`).join('')}</div>`;
  const body=!list.length?empty('没有符合长度的完整短句。'):
    state.reveal?heart(list)+statRow(list.slice(0,3).map(p=>[p.count,esc(p.word)])):
    bars+empty(`${icon('lock')}<h3>原话已隐藏</h3>打开后可查看心形词云、表情名和聊天切片。<br>${privateButton()}`);
  return page(4,'我们常说的那些话。',`筛出 ${nice(list.length)} 种短句，合计发出 ${nice(list.reduce((a,p)=>a+p.count,0))} 次。`,
    body,'去掉首尾标点和空白后取 2 至 7 字完整短句，按频次和空间排布。',state.reveal?privateButton():'');
}
function mirrors(rows){
  return `<div class="mirror-head"><span class="a">${alias(0)}</span>含词消息 · 条<span class="b">${alias(1)}</span></div><div class="mirrors">${rows.map(({word,num:[a,b]})=>{
    const m=Math.max(1,a,b);
    return `<div class="mirror"><b class="a">${nice(a)}</b><span><i style="width:${100*a/m}%"></i></span><strong>${esc(word)}</strong><span><i style="width:${100*b/m}%"></i></span><b class="b">${nice(b)}</b></div>`;
  }).join('')}</div>`;
}
function wordPage(food=false){
  const words=food?state.food:state.keywords, list=BookData.terms(state.s,words);
  const rank=list.filter(v=>v.count).sort((a,b)=>b.count-a.count);
  let txt='这组词在副本里没有出现，可以试试别的关键词。';
  if(rank.length){
    const {word,num:[a,b],count}=rank[0];
    txt=`「${esc(word)}」共出现在 ${nice(count)} 条消息里，`+(a===b?'两人一样多。':`${alias(a>b?0:1)} 多提了 ${nice(Math.abs(a-b))} 条。`);
  }
  return page(food?8:5,food?'聊到吃的，我们会点什么？':'同一个词，谁说得多？','每行只比较这一个词，条形长度以较高的一方为准。',
    mirrors(list)+(food && rank.length?statRow(rank.slice(0,3).map(r=>[r.count,esc(r.word)])):'')+note(txt),
    food?'按文字提及计数，不能据此判断实际消费。':'区分大小写 · 同条消息中同一个词重复出现只计一次。',button(food?'food':'keywords','换一组词'));
}
function faces(){
  const s=state.s, common=s.faces.filter(p=>p.num.every(Boolean));
  const body=common.length?`<div class="faces">${common.slice(0,20).map(({word,num},i)=>`<div><div class="face ${word.startsWith('[')||word.startsWith('贴纸')?'tag':''}">${!state.reveal && word.startsWith('[')?'表情 '+pad(i+1):esc(word)}</div>${split(num)}<div class="face-nums"><span class="a">${nice(num[0])}</span><span class="b">${nice(num[1])}</span></div></div>`).join('')}</div>`:empty('没有可确认的共同表情。<br>无标识的表情包无法按款式比较。');
  return page(6,'一个表情，两个人都懂。',`共找到 ${common.length} 款双方都用过的表情，按总次数展示至多 20 款。`,
    legend()+body+note(`每款下方是两人的使用次数与占比。${s.unknown?'另有 '+nice(s.unknown)+' 条表情包缺少附件标识。':''}${state.reveal?'':'方括号里的表情名称用编号代替。'}`),
    '按符号、方括号名称或贴纸编号逐次计数，不读取附件原图。');
}
function themes(){
  const list=BookData.terms(state.s,state.trend);
  const best=list.slice().sort((a,b)=>b.count-a.count)[0];
  return page(7,'同一个话题，十二个月。','每月各有多少条消息提到它？',legend()+`<div class="trends">${list.map(r=>`<section><div class="month"><b>${esc(r.word)}</b><span>${nice(r.count)} 条</span></div>${chart(r.points,true)}<div class="face-nums"><span class="a">●　${nice(r.num[0])}</span><span class="b">■　${nice(r.num[1])}</span></div></section>`).join('')}</div>`+
    note(best.count?`提到「${esc(best.word)}」的记录最多，有 ${best.points.filter(total).length} 个月出现过这个词。`:'这四个词都没有命中，换成你们常聊的事试试。'),
    '横轴为月份，纵轴为含词消息条数，各图独立定标。',button('trend','更换话题'));
}
function excerpt(str,query) {
  const text=Array.from(str);
  const pos=query?str.indexOf(query):-1;
  if(pos===-1)return esc(text.slice(0,54).join(''))+(text.length>54?'…':'');
  const hit=Array.from(str.slice(0,pos)).length,n=Array.from(query).length;
  const begin=Math.max(0,Math.min(text.length-54,hit-Math.floor((54-n)/2)));
  return (begin?'…':'')+esc(text.slice(begin,hit).join(''))+
    '<mark class="word-hit">'+esc(query)+'</mark>'+esc(text.slice(hit+n,begin+54).join(''))+
    (text.length>begin+54?'…':'');
}
function shares(){
  const s=state.s,months=Array.from({length:12},()=>[0,0]),nums=[0,0],days=new Map();
  for(const r of s.rows){
    if(r.kind!=='share')continue;
    const i=s.sides.get(r.who);
    months[r.month][i]++;nums[i]++;
    if(!days.has(r.date))days.set(r.date,[0,0]);
    days.get(r.date)[i]++;
  }
  const both=Array.from(days.values()).filter(p=>p.every(Boolean)).length;
  const best=months.reduce((m,p,i)=>total(p)>total(months[m])?i:m,0);
  const day=[...days].sort((a,b)=>total(b[1])-total(a[1]))[0];
  const chartBody=total(nums)?legend()+chart(months,true)+
    statRow([[total(nums),'分享消息'],[days.size,'分享天数'],[both,'双方都分享的天数']])+
    comparison(nums,'分享条数')+
    note(`${best+1} 月的分享最多，共 ${nice(total(months[best]))} 条。${dateLabel(day[0])} 这一天，聊天框里有 ${nice(total(day[1]))} 条作品分享。`):
    empty('这份副本中未识别到作品分享。<br>可在类型列标明「作品分享」，或使用 [分享作品] 占位。');
  return page(8,'刷到这一条，想发给你。','按月看两个人在私信里分享的作品。',chartBody,
    '只统计有明确标记或独立作品链接的消息。重复分享逐条计，不代表观看次数。');
}
function snippet(){
  const {s,query}=state;
  const hits=[];
  s.rows.forEach((r,i)=>{if(r.kind==='text' && r.body.includes(query))hits.push(i);});
  const key=state.hit=Math.max(0,Math.min(state.hit,hits.length-1));
  let body=`<div class="search noprint"><input aria-label="查找聊天词语" maxlength="30" id="query" value="${esc(query)}">${button('find','查找')}${privateButton()}</div>`;
  if(hits.length) {
    const index=hits[key], r=s.rows[index];
    const list=s.rows.slice(Math.max(0,index-1),index+3).filter(x=>x.date===r.date && Math.abs(x.t-r.t)<=30*60000);
    body+=`<div class="hit-info"><strong>${r.date}　${clock(r.t)}</strong><span>${key+1} / ${hits.length}</span><div>${button('prev','上一处',key===0?'disabled':'')}${button('next','下一处',key===hits.length-1?'disabled':'')}</div></div>`;
    body+=state.reveal?`<div class="dialogue">${list.map(x=>{
      const i=s.sides.get(x.who);
      const str=x.kind==='text'?x.body:'['+labels[x.kind]+']';
      return `<div class="bubble side${i}"><small>${alias(i)}<br>${clock(x.t)}</small><span>${excerpt(str,r===x?query:'')}</span></div>`;
    }).join('')}</div>`:empty('原话已隐藏，当前只显示命中时间。');
  } else body+=empty('没有找到这个词。请换一个文本关键词。');
  body+=mirrors(BookData.terms(s,[...new Set(['下雪','下雨','天气',query])]));
  return page(9,'翻回某一天。',`在 ${nice(hits.length)} 条消息里找到「${esc(query)}」。`,body,
    '同日半小时内，前一条至后两条 · 每条最多展示 54 字，省略处标 …。');
}
function events(){
  const list=state.events.filter(e=>e.start>=state.s.first.date && (e.end||e.start)<=state.s.last.date).sort((a,b)=>a.start.localeCompare(b.start));
  return page(10,'值得记下的日子。',`手动标记了 ${list.length} 件事。只记录你确认过的片段。`,
    `<div class="event-form noprint">
      <label>起始日<input type="date" id="begin" value="${state.day}" min="${state.s.first.date}" max="${state.s.last.date}"></label>
      <label>结束日（选填）<input type="date" id="finish" min="${state.s.first.date}" max="${state.s.last.date}"></label>
      <label class="event-text">手记标题<input type="text" id="eventName" maxlength="24" placeholder="给这一天起个名字"></label>
      <button class="primary small" data-do="add">添加</button>
     </div><p class="error" id="eventError" role="alert"></p>`+
    (list.length?`<ul class="event-list">${list.map(e=>`<li><b>${dateLabel(e.start)}${e.end&&e.end!==e.start?' – '+dateLabel(e.end):''}</b> <span>${esc(e.name)}</span><button data-do="remove" data-id="${e.id}" class="plain noprint" aria-label="删除这条手记">${icon('x')}</button></li>`).join('')}</ul>`:empty(`${icon('book')}<h3>留一页，自己写。</h3>同一天可以分开记，也可以把相邻几天写在一起。`))+
    `<div class="endmark">♡</div><p class="center muted">写到这里，刚好一整本。</p>`,
    '人工标记 · 不推断感情或事件性质。清空、重新导入或刷新后不保留。');
}
const renderers=[cover,calendar,hours,cloud,()=>wordPage(false),faces,themes,()=>state.data.platform==='dy'?shares():wordPage(true),snippet,events];
