'use strict';
// 所有词句和人物均为虚构。固定种子使示例可以反复核对。
function demoData(platform) {
  let seed=7397;
  function random(){seed=seed*16807%2147483647;return seed/2147483647;}
  function pick(a){return a[Math.floor(random()*a.length)];}
  const phrases='晚安|到家啦|好呀|早安|吃饭了吗|我也是|哈哈哈|知道啦|明天见|路上慢点|想你了|马上到|好好休息|等我一下|出发啦|在路上|好吃|午安|抱抱|快看|好漂亮|谢谢你|一起呀|我来啦|回头见|早点睡|周末见|辛苦了|真好|没问题|好久不见|今天好暖|别忘啦|想吃火锅|小心烫|下雨了|收到|有空吗|我带伞了|等你呀|咖啡时间|一起吃饭|好饿|好消息|好开心|等下聊|刚下班|好梦|慢慢来|明天聊|在呢|拍给我看|出门了|看月亮|加油|早点回来|快到了|晚霞好美|好主意|周末快乐|出太阳了|风好大|吃什么|我请客|带你去|一起散步'.split('|');
  const meals='咖啡|奶茶|奶茶|火锅|面包|蛋糕|饺子|烤肉|草莓|咖啡|火锅|奶茶|咖啡|冰淇淋'.split('|');
  const faces='🌙 ☀️ 🌻 🥰 🎂 ✨ 🌷 🥳 🤗 🍉 💙 🥹 ☕ 🌿 💌 🫶 🤍 🐈 🍜 🚲'.split(' ');
  const messages=[];
  const day=BookData.dayMs;
  for(let t=Date.UTC(2024,9,3);t<=Date.UTC(2025,11,31);t+=day){
    const date=BookData.iso(t);
    const peak=date==='2025-05-20';
    const special=date==='2025-02-14';
    const month=+date.slice(5,7);
    const n=peak?136:special?6:random()<.054?0:Math.floor(3+random()**1.5*(39+month*2));
    function add(h,m,sender,content,type=1,stickerId=''){
      messages.push({time:date+' '+BookData.pad(h)+':'+BookData.pad(m),sender,content,type,stickerId});
    }
    for(let i=0;i<n;i++){
      const side=random()<.54, who=side?'青禾':'云舟';
      const h=pick([0,1,6,7,7,8,8,9,9,10,11,11,12,12,12,12,13,13,14,15,16,17,18,18,18,19,19,20,20,21,21,21,21,22,22,22,23,23]);
      const x=random(), minute=Math.floor(random()*60);
      if(x<.082) add(h,minute,who,'[图片]',3);
      else if(x<.16) add(h,minute,who,'[表情包]',47,pick(['p1','p3','p6','p2','p4','p5']));
      else if(x<.20) add(h,minute,who,'[语音]',34);
      else if(x<.32) add(h,minute,who,pick(faces));
      else if(x<.43) add(h,minute,who,pick(['要不要一起吃','明天吃饭去试试','好饿，想吃','这家的','路过买了点'])+pick(meals)+pick(['','！','吧','，真的好吃']));
      else if(x<.48) add(h,minute,who,pick(['今天的天气真好','下雨了，你带伞了吗','月亮出来了','今天的晚霞是粉色的','明天一起去骑车吗','下雨天适合看书']));
      else if(x<.56) add(h,minute,who,side?pick(['早安','早安','晚安','明天见']):pick(['晚安','晚安','哈哈哈','到家啦']));
      else add(h,minute,who,phrases[Math.floor(random()**1.4*phrases.length)]);
    }
    if(special) ['窗外下雪了！','真的？我去窗边看看','等一下，给你拍一张','[图片]','像给树戴了一顶帽子。'].forEach((v,i)=>add(9,i+2,i%2?'云舟':'青禾',v,i===3?3:1));
    if(random()<.12) add(10,30,'系统','系统通知',10000);
  }
  if(platform==='dy'){
    for(const row of messages) {
      if(row.type===1 && random()<.16) {
        row.type='作品分享';row.content='[分享作品]';
      } else if(row.type===1 && random()<.19){
        row.content=pick(['好好笑','这个视频好有趣','我也喜欢这首歌','下次一起去','推荐给你','我收藏了','刚刷到','给你看看','今天的云好美']);
      }
      if(row.type===1) row.type='文字';
      if(row.type===47) row.type='表情包';
      if(row.type===34) row.type='语音';
      if(row.type===3) row.type='图片';
    }
  }
  return BookData.read(JSON.stringify({messages}),'json',platform);
}
