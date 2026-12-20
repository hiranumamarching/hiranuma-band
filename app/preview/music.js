'use strict';
window.PracticeMusic=(()=>{
  const sample=window.WinterSample;
  const role=location.pathname.split('/').pop().split('.')[0];
  const key='hiranuma.music.v1.'+(sample.trial?'trial':'winter');
  const parts=['金管','ドラム','鍵盤'];
  const tabs=['楽譜一覧','基礎練習一覧'];
  const pieces=[
    ['朝のパレード',96,'0244 5321 2345 4210','一拍ずつはっきりと、行進するように。'],
    ['風のステップ',112,'2421 0210 2342 1210','小節の最初をそろえよう。'],
    ['星空のワルツ',84,'024 531 234 210','１拍目を感じながら、軽やかに。'],
    ['ウォームアップ',64,'0000 2222 4444 2220','力を抜いて、均等な音で。'],
    ['上り下り',76,'0123 4321 2345 4321','テンポを変えずに繰り返そう。'],
    ['交互にきざむ',88,'0202 1313 2424 2020','４小節を止まらずに通そう。']
  ];
  const drums=['RLRL RRLL RLRL RLLR','RRLR LLRL RRLR LLRL','RLR LRL RLR LRL','RRRR LLLL RRLL RLRL','RRLL RLRL LLRR LRLR','RLRL LRLR RLRL LRLR'];
  const titles=(i,p)=>p===1&&i>=3?['一つ打ち','二つ打ちと交互打ち','左右の入れ替え'][i-3]:pieces[i][0];
  const el=(tag,cls,text)=>{
    const n=document.createElement(tag); if(cls)n.className=cls;
    if(text!==undefined)n.textContent=text; return n;
  };
  function button(text,fn,cls){
    const b=el('button',cls,text); b.type='button';b.onclick=fn;return b;
  }
  function read(){
    try{return JSON.parse(localStorage.getItem(key))||{};}catch{return {};}
  }
  function write(value){
    try{localStorage.setItem(key,JSON.stringify(value));return true;}
    catch{alert('端末に保存できません。ブラウザの保存設定をご確認ください。');return false;}
  }
  const active=s=>s && ['通常練習','自主練'].includes(s.種別) && (s.実施有無_am!=='なし'||s.実施有無_pm!=='なし');
  const dates=()=>sample.homeData().sessions.filter(active).sort((a,b)=>a.日付.localeCompare(b.日付));
  const label=s=>s.日付.slice(0,4)+'年 '+MonthView.date(s.日付).label+'　'+s.種別;
  function assigned(s){
    const preset=sample.trial?{}:{S20261205:[0,3],S20261212:[0,1,4],S20261226:[1,2,5]};
    return read().days?.[s.予定ID]??preset[s.予定ID]??[];
  }
  // Original four-bar examples. Use the same canvas for display and download.
  function sheet(index,part){
    const [,tempo,pattern,tip]=pieces[index], percussion=part===1;
    const bars=(percussion?drums[index]:pattern).split(' ');
    const canvas=el('canvas'); canvas.width=1200;canvas.height=1040;
    canvas.setAttribute('role','img');
    const pitch=x=>Number(x)+(part===2?1:0);
    const tone=x=>percussion?x:['ド','レ','ミ','ファ','ソ','ラ','シ'][pitch(x)];
    canvas.setAttribute('aria-label',titles(index,part)+' '+parts[part]+' '+bars.map(b=>[...b].map(tone).join(' ')).join(' ｜ '));
    const c=canvas.getContext('2d'),ink='#152c49',teal='#00695b';
    c.fillStyle='white';c.fillRect(0,0,1200,1040);
    function text(value,x,y,size,color=ink,align='left'){
      c.fillStyle=color;c.font='bold '+size+'px sans-serif';c.textAlign=align;c.fillText(value,x,y);
    }
    function line(x,y,u,v,w=3){
      c.lineWidth=w;c.strokeStyle=ink;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
    }
    text('平沼マーチング　／　練習用の見本',55,62,31,teal);
    text(parts[part]+'　♩ = '+tempo,1140,62,34,teal,'right');
    text(titles(index,part),55,146,56);
    text(percussion?'スネア　R 右手 ・ L 左手':part===0?'金管用・記譜音':'鍵盤用・ハ長調',1140,145,32,ink,'right');
    for(let r=0;r<2;r++){
      const y=280+r*345;
      for(let j=0;j<5;j++)line(52,y+j*24,1140,y+j*24);
      if(percussion){line(91,y+26,91,y+70,13);line(114,y+26,114,y+70,13);}
      else {
        c.save();c.translate(60,y-55);c.scale(1.02,1.02);c.lineWidth=7;c.strokeStyle=ink;
        const clef=new Path2D('M 34 151 C 4 133 31 96 54 115 C 88 152 13 178 5 127 C -3 88 75 60 46 10 C 11 38 70 173 49 193 Q 35 211 19 191');
        c.stroke(clef);c.beginPath();c.arc(22,188,9,0,7);c.fillStyle=ink;c.fill();c.restore();
      }
      if(!r){text(bars[0].length,164,y+43,48,ink,'center');text('4',164,y+91,48,ink,'center');}
      for(let k=0;k<2;k++){
        const bar=bars[2*r+k], start=200+470*k;
        text(1+r*2+k,start,y-51,29,teal);
        [...bar].forEach((v,j)=>{
          const x=start+(j+.5)*470/bar.length, n=percussion?6:pitch(v);
          const cy=y+120-12*n;
          if(!n)line(x-27,cy,x+27,cy);
          c.fillStyle=ink;c.beginPath();c.ellipse(x,cy,17,11,-.3,0,Math.PI*2);c.fill();
          const dir=n>=6?-1:1;
          line(x+dir*15,cy,x+dir*15,cy-dir*81,5);
          text(tone(v),x,y+199,37,teal,'center');
        });
        line(start+470,y,start+470,y+96,r&&k?10:4);
      }
      if(r)line(1124,y,1124,y+96);
    }
    text(tip,58,956,39);
    return canvas;
  }
  let auto=false;
  function home(status){
    const links=el('div','music-links');
    tabs.forEach((title,i)=>links.append(button(title+'  ›',()=>open(i))));
    status.append(links);
    const url=new URL(location.href), target=url.searchParams.get('music');
    if(!auto&&['scores','basics','day'].includes(target)){
      auto=true;
      if(location.protocol==='https:'){url.searchParams.delete('music');history.replaceState(history.state,'',url);}
      queueMicrotask(()=>open(target==='basics'?1:0,target==='day'?dates().at(-1):null));
    }
  }
  function dayLink(container,s){
    if(active(s))container.append(button('この日の楽譜・基礎練習  ›',()=>open(0,s),'music-day'));
  }
  function open(tab,day){
    if(document.querySelector('dialog.music'))return;
    let filter=0;
    const box=el('dialog','music');
    box.setAttribute('aria-label','楽譜と基礎練習');
    const head=el('header'), main=el('div','music-body');
    const heading=el('h2','','練習の教材');
    head.append(heading,button('閉じる',()=>box.close()));
    box.append(head,main);
    box.onclose=()=>box.remove();
    function reset(title){
      heading.textContent=title;main.replaceChildren();main.scrollTop=0;
    }
    function preview(i,part,scroll=main.scrollTop){
      reset(titles(i,part));
      const canvas=sheet(i,part);
      const link=el('a','music-download','楽譜をダウンロード（PNG）');
      link.href=canvas.toDataURL('image/png');
      link.download=parts[part]+'_'+titles(i,part)+'.png';
      const image=el('img');
      image.src=link.href;
      image.alt=canvas.getAttribute('aria-label');
      main.append(button('‹ 一覧に戻る',()=>{draw();main.scrollTop=scroll;},'music-back'));
      group(parts,part,p=>preview(i,p,scroll),'表示するパート');
      main.append(image,link,
        el('p','','スマホで保存できないときは、画像を長押ししてください。'));
      box.querySelector('.music-back').focus({preventScroll:true});
    }
    function group(items,current,action,name){
      const row=el('div','music-group');row.setAttribute('role','group');row.setAttribute('aria-label',name);
      items.forEach((v,i)=>{
        const b=button(v,()=>action(i));b.setAttribute('aria-pressed',String(current===i));row.append(b);
      });
      main.append(row);
    }
    function select(label,options,value,change){
      const field=el('label','',label), menu=el('select');
      for(const [v,t] of options)menu.add(new Option(t,v));
      menu.value=value;menu.onchange=()=>change(menu.value);field.append(menu);main.append(field);
    }
    function edit(){
      reset('この日の教材を選ぶ');
      const ids=new Set(assigned(day));
      main.append(el('strong','',label(day)),el('p','','全パート共通の選曲です。基礎練習は各パート用の教材に切り替わります。'));
      pieces.forEach((item,i)=>{
        if(i%3===0)main.append(el('h3','',tabs[i/3]));
        const field=el('label','music-check'),check=el('input');check.type='checkbox';check.checked=ids.has(i);
        check.onchange=()=>check.checked?ids.add(i):ids.delete(i);
        const name=i<3?titles(i,0):titles(i,0)+'（ドラムは'+titles(i,1)+'）';
        field.append(check,document.createTextNode(name));main.append(field);
      });
      main.append(button('この端末に保存',()=>{
        const d=read();d.days={...d.days,[day.予定ID]:[...ids]};
        if(write(d))draw();
      },'primary'),button('キャンセル',draw));
    }
    function draw(){
      reset(day?'この日の教材':'練習の教材');
      const sessions=dates();
      if(day&&!sessions.includes(day)&&!sessions.some(s=>s.予定ID===day.予定ID))sessions.push(day);
      if(sessions.length)select('練習日',[['','すべての教材'],...sessions.map(s=>[s.予定ID,label(s)])],day?.予定ID||'',v=>{
        day=sessions.find(s=>s.予定ID===v);draw();
      });
      if(!day)group(tabs,tab,i=>{tab=i;draw();},'教材の種類');
      group(['すべて',...parts],filter,i=>{filter=i;draw();},'パート');
      const visible=filter?[filter-1]:parts.map((_,i)=>i);
      const ids=day?assigned(day):pieces.map((_,i)=>i);
      if(day&&role==='admin')main.append(button('この日の教材を変更',edit,'music-edit'));
      if(day&&!ids.length)main.append(el('p','','この日の教材はまだ登録されていません。'));
      const songs=ids.filter(i=>i<3).sort();
      const basics=ids.filter(i=>i>=3).sort();
      if((day||tab===0)&&songs.length){
        if(day)main.append(el('h3','',tabs[0]));
        for(const i of songs){
          const card=el('section','music-piece');
          const title=el('div');
          title.append(el('strong','',titles(i,0)),el('small','','♩ = '+pieces[i][1]+'　4小節'));
          const actions=el('div','part-actions');
          for(const p of visible){
            const b=button(parts[p]+' ›',()=>preview(i,p));
            b.setAttribute('aria-label',titles(i,0)+' '+parts[p]+'の楽譜を開く');
            actions.append(b);
          }
          card.append(title,actions);main.append(card);
        }
      }
      if((day||tab===1)&&basics.length){
        if(day)main.append(el('h3','',tabs[1]));
        for(const p of visible){
          const card=el('section','music-piece');
          card.append(el('strong','',parts[p]));
          for(const i of basics){
            const row=button('',()=>preview(i,p),'music-row');
            row.append(el('span','',titles(i,p)),el('span','','♩ = '+pieces[i][1]+'　›'));
            row.setAttribute('aria-label',parts[p]+' '+titles(i,p)+'を開く');
            card.append(row);
          }
          main.append(card);
        }
      }
      if(day)main.append(button('すべての教材を見る',()=>{day=null;draw();},'music-back'));
      main.append(el('p','','見本の教材です。練習日の設定はこの端末だけに保存されます。'));
    }
    document.body.append(box);draw();box.showModal();
  }
  window.addEventListener('load',()=>{
    document.querySelector('#preview-reset')?.addEventListener('click',()=>{
      try{
        if(!localStorage.getItem(sample.trial?'hiranuma.preview.start.v1':'hiranuma.preview.winter.v1'))localStorage.removeItem(key);
      }catch{ /* 保存が無効なブラウザでは変更なし */ }
    });
  });
  return {home,dayLink};
})();
