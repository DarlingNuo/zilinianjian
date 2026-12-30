'use strict';
// 内部时间以 UTC 字段表示北京时间，避免受浏览器所在时区及夏令时影响。
const BookData = (() => {
  const dayMs = 86400000, bj = 8 * 3600000;
  const pad = n => String(n).padStart(2, '0');
  const iso = t => new Date(t).toISOString().slice(0, 10);
  const clock = t => new Date(t).toISOString().slice(11, 16);
  const dateSource = String.raw`\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}日?[ T\t]+(?:(?:上午|下午|晚上|凌晨|中午|AM|PM)\s*)?\d{1,2}[:：]\d{1,2}(?:[:：]\d{1,2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})?`;
  const front = new RegExp('^[\\[【(]?(' + dateSource + ')[\\]】)]?\\s*[,，]?\\s*(.*)$', 'i');
  const back = new RegExp('^(.{1,120}?)\\s+[\\[【(]?(' + dateSource + ')[\\]】)]?\\s*(.*)$', 'i');
  function time(value) {
    const str = String(value ?? '').trim();
    if (/^\d{10}(?:\.\d+)?$|^\d{13}$/.test(str))
      return Math.floor(Number(str) * (str.length === 13 && !str.includes('.') ? 1 : 1000)) + bj;
    const m = str.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?[ T\t]+(?:(上午|下午|晚上|凌晨|中午|AM|PM)\s*)?(\d{1,2})[:：](\d{1,2})(?:[:：](\d{1,2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?$/i);
    if (!m) return NaN;
    let [, y, mo, d, am, h, mi, sec = 0, ms = '', zone] = m;
    h = +h; mo = +mo;
    if (y < 1000 || y > 9998 || mo < 1 || mo > 12 || d < 1 ||
        d > new Date(Date.UTC(+y, mo, 0)).getUTCDate() || h > 23 || mi > 59 || sec > 59) return NaN;
    if (am) {
      if (h > 12) return NaN;
      if (/下午|晚上|PM/i.test(am)) h = h % 12 + 12;
      else if (am === '中午') h = h < 10 ? h + 12 : h;
      else h %= 12;
    }
    let t = Date.UTC(+y, mo - 1, +d, h, +mi, +sec, +ms.slice(0,3).padEnd(3,'0'));
    if (!zone) return t;
    if (/^z$/i.test(zone)) return t + bj;
    const zh = +zone.slice(1,3), zm = +zone.slice(-2);
    if (zh > 23 || zm > 59) return NaN;
    return t + bj - (zone[0] === '+' ? 1 : -1) * (zh * 60 + zm) * 60000;
  }
  const labels = {text:'文字与引用',sticker:'表情包',image:'图片',share:'作品分享',other:'其他'};
  const issueNames = {system:'系统提示',time:'日期或时间无效',sender:'缺少发送者',empty:'正文为空',format:'格式未识别'};
  const norm = key => key.toLowerCase().replace(/[\s_\-]/g,'');
  function keyed(obj) {
    const res = Object.create(null);
    for (const k of Object.keys(obj)) res[norm(k)] = obj[k];
    return res;
  }
  function take(o, keys) {
    for (const key of keys) {
      let v = o[key];
      if (v != null && typeof v !== 'object' && String(v).trim() !== '') return String(v).trim();
    }
    return '';
  }
  const fields = {
    time:'时间 发送时间 消息时间 创建时间 日期时间 时间戳 私信时间 发送日期 发送时间(北京时间) 发送时间（北京时间） sendtimems createtimems time datetime timestamp createtime strtime formattedtime createdat sentat msgtime sendtime msgcreatetime createtimestamp 日期 date'.split(' '),
    sender:'发送者 发送人 发件人 发送方 发送者昵称 发送人昵称 发送者名字 发信人 发言人 对话人 用户昵称 发送方昵称 发送账号 昵称 用户名 名称 senderdisplayname sendername displayname nickname sender fromname from author name username realname sendernickname senderid senderusername realsenderid talker'.split(' '),
    dir:'是否发送 是否自己发送 是否为自己 是否为发送者 是否发送者 是否本人 是否本人发送 方向 发送方向 direction issender issend isself isme fromme sendbyme'.split(' '),
    body:'内容 消息内容 聊天内容 正文 消息 文本 私信内容 文字内容 消息正文 messagecontent parsedcontent content text strcontent message msg body displaycontent rawcontent'.split(' '),
    room:'会话id 会话编号 对话id 会话标识 conversationid conversationshortid chatid threadid 会话名称 会话对象 聊天对象 对话对象 会话 联系人 对话 conversation chatname conversationname contact'.split(' '),
    type:'类型 消息类型 消息种类 typename type msgtype localtype messagetype'.split(' '),
    tag:'表情编号 表情标识 stickerid emojimd5 md5 emojiid'.split(' ')
  };
  function unpack(obj) {
    const o = keyed(obj);
    let body = take(o,fields.body), sender = take(o,fields.sender), when = take(o,fields.time);
    if (o.sender && typeof o.sender === 'object')
      sender = take(keyed(o.sender), ['displayname','nickname','name','id','username']) || sender;
    if (o.content && typeof o.content === 'object')
      body = take(keyed(o.content),['text','content','title','name']) || body;
    const dir = take(o,fields.dir);
    if (/^(1|true|是|我|发送|sent|outgoing)$/i.test(dir)) sender = '我';
    else if (/^(0|false|否|对方|接收|收到|received|incoming)$/i.test(dir) && !sender) sender = '对方';
    const date = take(o,['日期','date']);
    if (date && /^\d\d?[:：]/.test(when)) when = date + ' ' + when;
    return [when,sender,body,take(o,fields.type),take(o,fields.tag),take(o,fields.room)];
  }
  function classify(body, typ) {
    if (/^(47|表情包?消息|表情包?|动画表情|贴纸|emoji|sticker|emoticon)$/i.test(typ) ||
        /^\[(?:动画表情|表情包?|贴纸|emoji|sticker)(?:[:：].+)?\]$/i.test(body)) return 'sticker';
    if (/^(3|图片消息|图片|图像|image|img|photo)$/i.test(typ) || /^\[(图片|照片|image|photo|img)\]$/i.test(body)) return 'image';
    if (/^\[(?:视频|语音|位置|文件|链接|其他|语音消息|名片|转账|红包|小程序|通话|视频通话|语音通话|音乐|audio|video|file|voice)(?:[:： ].*)?\]$/i.test(body) ||
        /^(\s*<\?xml|<msg[ >])/i.test(body)) return 'other';
    if (typ && !/^(0|1|49|57|文本|文本消息|文字|文字消息|文字与引用|引用消息|引用|回复|text|quote|reply|textmessage)$/i.test(typ)) return 'other';
    return 'text';
  }
  // 保留 CSV 引号中的换行、分隔符与双引号。
  function table(raw, delimiter) {
    const records = [];
    let row = [], cell = '', quoted = false;
    for (let i=0;i<raw.length;i++) {
      const c = raw[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (raw[i+1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else if (c === '"' && !cell.trim()) { cell=''; quoted = true; }
      else if (c === delimiter) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); records.push(row); row=[]; cell=''; }
      else cell += c;
    }
    if (quoted) throw Error('CSV 引号未闭合。请检查含逗号、双引号或换行的单元格。');
    if (row.length || cell) records.push([...row,cell]);
    return records;
  }
  function getArray(obj, depth=0) {
    if (Array.isArray(obj)) return obj;
    if (depth > 6 || !obj || typeof obj !== 'object') return null;
    const o = keyed(obj);
    for (const k of ['conversations','会话列表','directmessages','私信记录','私信','messages','messagelist','msglist','msgs','records','list','data','chats','items','聊天记录','消息列表','消息']) {
      const result = getArray(o[k],depth+1);
      if (result) return result;
    }
    return take(o,fields.time) ? [obj] : null;
  }
  function read(input, ext='', platform='wx') {
    const raw = String(input).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
    if (!raw) throw Error('没有读到内容。请粘贴带日期的记录，或选择非空文件。');
    if (raw.includes('\u0000')) throw Error('未识别为普通文本。请将副本另存为 UTF-8 的 TXT、CSV 或 JSON。');
    const rooms=new Map(), ignored={system:0,time:0,sender:0,empty:0,format:0};
    function add(when,who='',body='',type='',tag='',room='',group='') {
      who = who.trim(); body = body.trim();
      if (/^(系统|系统提示|系统消息|微信团队提示|system|system message|10000|10002|100000|sysmsg|notice|撤回)$/i.test(type) ||
          /^(系统|系统消息|系统提示|system|system message)$/i.test(who) ||
          /^(?:\[系统(?:消息|提示)?\]|<sysmsg\b)|^(?:你|对方|".{1,100}"|“[^”]+”)撤回了一条消息[。.]?$/.test(body)) return ignored.system++;
      const t = time(when);
      if (!Number.isFinite(t)) return ignored.time++;
      if (!who) return ignored.sender++;
      let kind;
      if(platform==='dy' && (/^(?:作品分享|分享作品|视频分享|分享视频|分享抖音|抖音作品|aweme|share[_-]?video|video[_-]?share|share[_-]?aweme)$/i.test(type) ||
          /^\[(?:分享视频|分享作品|作品分享|视频分享|抖音作品|抖音视频)\]/.test(body) ||
          /^https?:\/\/(?:v\.douyin\.com\/[a-z\d_-]+\/?|(?:www\.)?douyin\.com\/video\/\d+)(?:[?#]\S*)?$/i.test(body)))kind='share';
      else if(platform==='dy' && /^\d+$/.test(type))kind=classify(body,body?'':'其他');
      else kind=classify(body,type);
      if (!body && (kind === 'text' || (!type && !tag))) return ignored.empty++;
      if (kind==='sticker') {
        tag = tag || (body.match(/\bmd5=["']([^"']+)["']/i)||[])[1] ||
          (body.match(/^\[(?:动画表情|表情包?|贴纸|emoji|sticker)[:：](.+)\]$/i)||[])[1] || '';
      }
      const key=JSON.stringify([group,room]);
      if(!rooms.has(key))rooms.set(key,{room,rows:[]});
      rooms.get(key).rows.push({t,who,body,kind,tag});
    }
    let format = '文本';
    const first = raw.split('\n',1)[0];
    const delimiter = ['\t',',',';'].find(c => {
      const keys=first.replace(/"/g,'').split(c).map(norm);
      return keys.length>1 && keys.some(k=>fields.time.includes(k)) && keys.some(k=>fields.sender.includes(k)||fields.dir.includes(k)||fields.body.includes(k));
    });
    if (/^(json|jsonl|ndjson)$/.test(ext) || /^(?:\{|\[\s*(?:\{|\]|$))/.test(raw)) {
      format='JSON';
      let array,doc;
      try { doc=JSON.parse(raw);array=getArray(doc); }
      catch {
        const lines = raw.split('\n').filter(l=>l.trim());
        if (!lines.every(l=>l.trim().startsWith('{'))) throw Error('JSON 结构不完整。请核对括号、双引号和逗号。');
        array = lines.map(l=>{ try {return JSON.parse(l);} catch {return null;} });
        if (!array.some(Boolean)) throw Error('JSON 无法解析。请使用消息数组或每行一个消息对象。');
      }
      if (!array) throw Error('找不到消息数组。请把记录放在 messages 或 data.list 中。');
      const meta=doc?.session?.nickname||doc?.meta?.name;
      const room=typeof meta==='string'?meta:'';
      if(doc?.weflow)format='WeFlow JSON';
      if((doc?.weflow||doc?.platform==='wx'||doc?.platform==='wechat')&&platform==='dy')
        throw Error('检测到微信副本，请选「微信聊天」后重新导入。');
      if((doc?.platform==='dy'||doc?.platform==='douyin')&&platform==='wx')
        throw Error('检测到抖音副本，请选「抖音私信」后重新导入。');
      const memberNames=new Map(),usedNames=new Set(['我']);
      const isLab=!!doc?.chatlab;
      if(isLab)format='ChatLab JSON';
      for (const [index,item] of array.entries()) {
        if (!item || typeof item!=='object' || Array.isArray(item)) {ignored.format++;continue;}
        const obj=keyed(item);
        const children=take(obj,fields.time)?null:getArray(obj);
        if (children) {
          const label=take(obj,[...fields.room,'title','name','会话名','名称','好友昵称'])||('会话 '+(index+1));
          for(const row of children) {
            if(!row || typeof row!=='object' || Array.isArray(row)){ignored.format++;continue;}
            const args=unpack(row);
            args[5]=args[5]||label;
            add(...args,'group'+index);
          }
        } else {
          const args=unpack(item);
          // 已有的明文消息使用稳定发送者字段区分同名与改名，年报默认仍用代号。
          if(doc?.weflow && /^(0|false)$/i.test(take(obj,fields.dir))){
            const id=take(obj,['senderusername','senderid','realsenderid']);
            if(id){
              if(!memberNames.has(id)){
                const label=take(obj,['senderdisplayname','sendername','nickname'])||'对方';
                let distinct=label;
                for(let suffix=2;usedNames.has(distinct);suffix++)distinct=label+' ('+suffix+')';
                usedNames.add(distinct);memberNames.set(id,distinct);
              }
              args[1]=memberNames.get(id);
            }
          }
          if(isLab){
            const typ=Number(item.type);
            args[3]=typ===0?'文字':typ===1?'图片':typ===5?'表情包':'其他';
          }
          args[5]=args[5]||room;
          add(...args);
        }
      }
    } else if (delimiter || ext==='csv' || ext==='tsv') {
      if (!delimiter) throw Error('CSV 表头无法识别。首行请用「时间,发送者,内容,类型」，类型可省略。');
      format=delimiter === '\t' ? '制表符表格' : 'CSV';
      const records=table(raw,delimiter);
      const heads=records.shift().map(norm);
      if (new Set(heads).size!==heads.length) throw Error('有重复的列名，请给每一列使用不同的表头。');
      for (const r of records) {
        if (r.length===1 && !r[0].trim()) continue;
        if (r.length!==heads.length) {ignored.format++;continue;}
        add(...unpack(Object.fromEntries(heads.map((h,i)=>[h,r[i]]))));
      }
    } else {
      let pending = null;
      function flush() {
        if (pending) {add(pending.when, pending.who, pending.text.join('\n'));pending=null;}
      }
      for (const line of raw.split('\n')) {
        const l = line.trim();
        if (!l) continue;
        const m = l.match(front), r = m ? null : l.match(back);
        if (m || r) {
          flush();
          const when = m ? m[1] : r[2];
          const rest = (m ? m[2] : r[3]).trim();
          const parts = !m ? null : rest.match(/^([^:：\t]{0,120}?)(?:\s*[:：]\s*|\t+)(.*)$/);
          const who = (r ? r[1].replace(/[:：]$/,'') : parts ? parts[1] : rest).replace(/^'(.+)'$/,'$1');
          const body = r ? rest.replace(/^[:：]\s*/,'') : parts ? parts[2] : '';
          pending = {when,who,text:body?[body]:[]};
        } else if (pending && !pending.who && !pending.text.length) {
          const parts = l.match(/^([^:：\t]{1,120}?)\s*[:：]\s*(.*)$/);
          if (parts) {pending.who=parts[1]; if(parts[2])pending.text.push(parts[2]);}
          else pending.text.push(l);
        } else if (pending && (!pending.text.length || /^\s/.test(line)) && !/^\d{4}[-/.年]/.test(l)) {
          pending.text.push(l);
        } else {flush();ignored.format++;}
      }
      flush();
    }
    if (!rooms.size) {
      const details=Object.entries(ignored).filter(([,n])=>n).map(([k,n])=>issueNames[k]+' '+n).join('、');
      throw Error('没有可统计的消息。'+(details?details+'。':'')+'请检查编码，确保每条有完整年月日、时间、发送者和内容。');
    }
    const sessions=[...rooms.values()].map(({rows,room})=>indexSession(rows,room,ignored,format,platform));
    return {...sessions[0],sessions};
  }
  function indexSession(rows,room,ignored,format,platform) {
    rows.sort((a,b)=>a.t-b.t);
    const people = new Map();
    for (const r of rows) {
      r.date=iso(r.t); r.year=r.date.slice(0,4); r.month=+r.date.slice(5,7)-1;
      people.set(r.who,(people.get(r.who)||0)+1);
    }
    const names=Array.from(people.keys()).sort((a,b)=>people.get(b)-people.get(a));
    if(names.includes('我')) names.unshift(names.splice(names.indexOf('我'),1)[0]);
    return {rows,names,people,ignored,format,platform,room};
  }
  function summarize(data, pair, year, from='', to='') {
    const sides = new Map(pair.map((v,i)=>[v,i]));
    const rows = data.rows.filter(r=>sides.has(r.who)&&r.year===year&&(!from||r.date>=from)&&(!to||r.date<=to));
    if (!rows.length) throw Error('这一年没有所选人物的消息。请重新选择。');
    const kinds={text:0,sticker:0,image:0,...(data.platform==='dy'?{share:0}:{}),other:0}, totals=[0,0], days=new Map();
    const hours=Array.from({length:24},()=>[0,0]), months=Array(12).fill(0);
    const start=[0,0], end=[0,0], phrases=new Map(), faces=new Map(), codes=new Map();
    function bump(map,key,i) {
      if (!map.has(key)) map.set(key,[0,0]);
      map.get(key)[i]++;
    }
    let unknown=0;
    const seg = typeof Intl.Segmenter==='function' ? new Intl.Segmenter('zh',{granularity:'grapheme'}) : null;
    const symbol=/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u;
    for(const r of rows) {
      const i = sides.get(r.who);
      kinds[r.kind]++; totals[i]++; months[r.month]++; hours[Math.floor(r.t/3600000)%24][i]++;
      if(!days.has(r.date)) days.set(r.date,{date:r.date,count:0,num:[0,0],stickers:0,first:i});
      const d=days.get(r.date);
      d.count++; d.num[i]++; d.last=i;
      if(r.kind==='sticker') {
        d.stickers++;
        if(r.tag) {
          if(!codes.has(r.tag)) codes.set(r.tag,'贴纸 '+pad(codes.size+1));
          bump(faces,codes.get(r.tag),i);
        } else unknown++;
      }
      if(r.kind!=='text' && r.kind!=='sticker')continue;
      if(r.kind==='text') {
        const phrase = r.body.replace(/^[\s\p{P}~～]+|[\s\p{P}~～]+$/gu,'');
        if (/^[\p{L}\p{N}]{2,7}$/u.test(phrase) && !/^[\p{N}]+$/u.test(phrase) && !/[\[\]【】]/.test(r.body)) bump(phrases,phrase,i);
      }
      if (r.kind==='sticker' && (r.tag || /^\[(?:表情|表情包|动画表情|贴纸|emoji|sticker)\]$/i.test(r.body))) continue;
      for (const b of r.body.match(/\[[\p{L}\p{N}]{1,8}\]/gu)||[]) {
        if(!/^\[(图片|表情包|表情|动画表情|贴纸|语音|视频|文件|位置|链接|音乐|红包|转账|系统消息|emoji|sticker|image|photo|file|video)\]$/i.test(b)) bump(faces,b,i);
      }
      if(symbol.test(r.body)) {
        const tokens=seg?seg.segment(r.body):r.body;
        for(const entry of tokens) {
          const token=seg?entry.segment:entry;
          if(symbol.test(token)) bump(faces,token,i);
        }
      }
    }
    const daily=[...days.values()];
    for(const d of daily) {start[d.first]++;end[d.last]++;}
    function rank(map) {
      return Array.from(map,([word,num])=>({word,num,count:num[0]+num[1]})).sort((a,b)=>b.count-a.count);
    }
    return {year,rows,sides,kinds,totals,days,hours,months,start,end,unknown,
      phrases:rank(phrases), faces:rank(faces),mutual:daily.filter(d=>d.num.every(Boolean)).length,
      peak:daily.reduce((a,b)=>a.count>=b.count?a:b),first:rows[0],last:rows[rows.length-1]};
  }
  function terms(s,words) {
    return words.map(word=>{
      const num=[0,0], points=Array.from({length:12},()=>[0,0]);
      for(const r of s.rows) {
        if(r.kind!=='text'||!r.body.includes(word)) continue;
        const i=s.sides.get(r.who);
        num[i]++;points[r.month][i]++;
      }
      return {word,num,count:num[0]+num[1],points};
    });
  }
  return {pad,iso,clock,labels,issueNames,read,summarize,terms,dayMs,timeFields:fields.time,norm};
})();
