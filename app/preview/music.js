'use strict';
window.PracticeMusic=(()=>{
  const sample=window.WinterSample;
  const role=location.pathname.split('/').pop().split('.')[0];
  const key='hiranuma.music.v1.'+(sample.trial?'trial':'winter');
  const parts=['金管','ドラム','鍵盤'];
  const tabs=['曲','基礎練習'];
  // The demo catalogue keeps an instrument ID separate from its display name.
  const instruments=[
    ['tp1','トランペット 1',0,'tp1 tp 1 trumpet1 trumpet 1 ペット1'],
    ['tp2','トランペット 2',0,'tp2 tp 2 trumpet2 trumpet 2 ペット2'],
    ['sn','スネア',1,'sn sd スネアドラム 小太鼓 こだいこ snare'],
    ['tn','テナードラム',1,'テナー tenor td'],
    ['bd','バスドラム',1,'大太鼓 おおだいこ bass bd'],
    ['xy','木琴',2,'もっきん シロフォン シロホン xylophone xylo'],
    ['gl','グロッケン',2,'鉄琴 てっきん グロッケンシュピール glockenspiel']
  ].map(([id,name,family,aliases])=>({id,name,family,aliases}));
  const arrangements=['tp1 tp2 sn tn bd xy gl','tp1 tp2 sn bd xy','tp1 sn xy gl'];
  const available=i=>instruments.filter(v=>i>=3||arrangements[i].split(' ').includes(v.id));
  const readings=['あさのぱれーど','かぜのすてっぷ','ほしぞらのわるつ','うぉーむあっぷ','のぼりおり','こうごにきざむ'];
  const normalize=value=>value.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/[.・]/g,'').trim();
  const scoreId=(i,v)=>i+'-'+v.id;
  function piecesForSearch(){
    return pieces.flatMap((_,i)=>available(i).map(v=>{
      const title=titles(i,v.family);
      const reading=i>=3&&v.family===1?['ひとつうち','ふたつうちとこうごうち','さゆうのいれかえ'][i-3]:readings[i];
      const words=normalize([title,reading,v.name,v.name.replaceAll(' ',''),v.aliases,parts[v.family],tabs[i<3?0:1]].join(' '));
      return {i,v,title,words,id:scoreId(i,v)};
    }));
  }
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
  function sheet(index,v){
    const part=v.family;
    const [,tempo,pattern,tip]=pieces[index], percussion=part===1;
    const rhythm=drums[index];
    const sticks=v.id==='tn'?rhythm.replace(/[RL]/g,ch=>ch==='R'?'L':'R'):
      v.id==='bd'?rhythm.split(' ').map(bar=>Array.from(bar,(_,i)=>i%2?'L':'R').join('')).join(' '):rhythm;
    const bars=(percussion?sticks:pattern).split(' ');
    const canvas=el('canvas'); canvas.width=1200;canvas.height=1040;
    canvas.setAttribute('role','img');
    const pitch=x=>v.id==='tp2'?Math.max(0,Number(x)-2):v.id==='gl'?Math.min(6,Number(x)+2):Number(x)+(part===2?1:0);
    const tone=x=>percussion?x:['ド','レ','ミ','ファ','ソ','ラ','シ'][pitch(x)];
    canvas.setAttribute('aria-label',titles(index,part)+' '+v.name+' '+bars.map(b=>[...b].map(tone).join(' ')).join(' ｜ '));
    const c=canvas.getContext('2d'),ink='#152c49',teal='#00695b';
    c.fillStyle='white';c.fillRect(0,0,1200,1040);
    function text(value,x,y,size,color=ink,align='left'){
      c.fillStyle=color;c.font='bold '+size+'px sans-serif';c.textAlign=align;c.fillText(value,x,y);
    }
    function line(x,y,u,v,w=3){
      c.lineWidth=w;c.strokeStyle=ink;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
    }
    text('平沼マーチング　／　練習用の見本',55,62,31,teal);
    text(v.name+'　♩ = '+tempo,1140,62,34,teal,'right');
    text(titles(index,part),55,146,56);
    text(percussion?'R 右手 ・ L 左手':part===0?'金管用・記譜音':'鍵盤用・ハ長調',1140,145,32,ink,'right');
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
  const validUrl=value=>typeof value==='string'&&/^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]{30,160}\/exec$/.test(value);
  // The member invitation contains only Drive destinations. Drive enforces access.
  const member=!sample.trial && ['parent','teacher'].includes(role);
  const memberKey='hiranuma.winter.memberMusic.v1';
  async function memberLinks(){
    const fragment=location.hash.startsWith('#scores=')?location.hash.slice(8):'';
    let invitation=fragment;
    try{invitation ||= localStorage.getItem(memberKey);}catch{}
    if(!invitation || !/^[\w-]{33}(?:\.[\w-]{33}){2}~[\w-]{86}$/.test(invitation))return null;
    const [ids,signature]=invitation.split('~');
    const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
    // Only the independent public verification key is shipped with the preview.
    const key=await crypto.subtle.importKey('raw',bytes('BNDuYgeq6dmbLZhjKUkERKqe4a497HVwy64foZOXV09v/zSupeKRemmwqr5JvTlKOuNtgkuyEb1oPMmAjASUpLM='),
      {name:'ECDSA',namedCurve:'P-256'},false,['verify']);
    if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,bytes(signature),new TextEncoder().encode(ids)))return null;
    if(fragment){
      try{localStorage.setItem(memberKey,invitation);}catch{}
    }
    return ids.split('.');
  }
  const shared=member?memberLinks().catch(()=>null):null;
  function libraryUrl(){
    if(member)return '';
    const url=read().libraryUrl;
    return validUrl(url)?url:'';
  }
  const adminLibrary=role==='admin'&&!sample.trial;
  function destination(url,action='admin'){
    return adminLibrary?url+'?winterUpload='+action:url;
  }
  function driveLink(url,action){
    const link=el('a','music-drive');
    link.href=destination(url,action);link.target='_blank';link.rel='noopener noreferrer';
    return link;
  }
  let updateDock=()=>{};
  function bindDock(menu,button){
    const add=adminLibrary?el('button','home-upload','＋ 追加'):null;
    if(add){
      add.type='button';
      add.setAttribute('aria-label','楽譜・音源を追加');
      add.setAttribute('aria-haspopup','dialog');
      add.onclick=()=>open(0,null,true,true);
    }
    button.setAttribute('aria-haspopup','dialog');
    button.onclick=()=>open(0,null,true);
    // Use a native link so Safari opens the library on the original tap.
    updateDock=()=>{
      const url=libraryUrl();
      const old=menu.querySelector('.open-scores');
      if(old && (url?old.href===destination(url):old===button))return;
      let next=button;
      if(url){
        next=driveLink(url);
        next.className='open-scores';
        next.setAttribute('aria-label','楽譜と音源を新しいタブで開く');
        next.append(...Array.from(button.childNodes,n=>n.cloneNode(true)));
      }
      if(old)old.replaceWith(next);else if(sample.trial)menu.append(next);else menu.prepend(next);
      if(add){
        const previous=menu.querySelector('.home-upload');
        let upload=add;
        if(url){
          upload=driveLink(url,'add');
          upload.className='home-upload';
          upload.textContent=add.textContent;
          upload.setAttribute('aria-label','楽譜・音源を追加（新しいタブ）');
        }
        if(previous)previous.replaceWith(upload);else menu.append(upload);
      }
      const options=menu.querySelector('.music-options');
      if(options)options.hidden=!url;
    };
    updateDock();
    window.addEventListener('storage',e=>{if(!e.key||e.key===key)updateDock();});
    window.addEventListener('pageshow',updateDock);
  }
  let auto=false;
  function openRequested(){
    const url=new URL(location.href), target=url.searchParams.get('music');
    if(!auto&&['scores','basics','day'].includes(target)){
      auto=true;
      if(location.protocol==='https:'){url.searchParams.delete('music');history.replaceState(history.state,'',url);}
      queueMicrotask(()=>open(target==='basics'?1:0,target==='day'?dates().at(-1):null,target==='scores'));
    }
  }
  function dayLink(container,s){
    if(active(s))container.append(button('この日の楽譜・基礎練習  ›',()=>open(0,s),'music-day'));
  }
  function open(tab,day,showLibrary=false,adding=false){
    if(document.querySelector('dialog.music'))return;
    let filter=0, query='', mode='all', expanded=null;
    const catalogue=piecesForSearch();
    function saved(field){
      const ids=read()[field];
      return Array.isArray(ids)?ids.filter(id=>catalogue.some(r=>r.id===id)):[];
    }
    function star(item,full=false){
      const b=button('',()=>{
        const ids=saved('favorites');
        const next=ids.includes(item.id)?ids.filter(id=>id!==item.id):[item.id,...ids];
        if(write({...read(),favorites:next})){
          refresh();
          if(!full&&mode==='favorites')results();
        }
      },'music-star');
      function refresh(){
        const on=saved('favorites').includes(item.id);
        b.setAttribute('aria-pressed',String(on));
        b.setAttribute('aria-label',item.title+' '+item.v.name+(on?'をお気に入りから外す':'をお気に入りに追加'));
        b.textContent=(on?'★':'☆')+(full?(on?' 登録済み':' お気に入り'):'');
      }
      refresh();return b;
    }
    const box=el('dialog','music');
    box.setAttribute('aria-label','楽譜と基礎練習');
    const head=el('header'), main=el('div','music-body');
    const heading=el('h2','','練習の教材');
    head.append(heading,button('閉じる',()=>box.close()));
    box.append(head,main);
    box.onclose=()=>{box.remove();updateDock();};
    function reset(title){
      heading.textContent=title;main.replaceChildren();main.scrollTop=0;
    }
    function preview(item,scroll=main.scrollTop){
      const {i,v,title,id}=item;
      reset(title);
      const canvas=sheet(i,v);
      const link=el('a','music-download','楽譜をダウンロード（PNG）');
      link.href=canvas.toDataURL('image/png');
      link.download=v.name+'_'+title+'.png';
      const image=el('img');
      image.src=link.href;image.alt=canvas.getAttribute('aria-label');
      const controls=el('div','score-controls');
      controls.append(button('‹ 一覧に戻る',()=>{draw();main.scrollTop=scroll;},'music-back'),star(item,true));
      main.append(controls);
      select('楽器・パート',available(i).map(x=>[x.id,x.name]),v.id,value=>{
        preview(catalogue.find(r=>r.i===i&&r.v.id===value),scroll);
      });
      main.append(image,link,el('p','','スマホで保存できないときは、画像を長押ししてください。'));
      write({...read(),recent:[id,...saved('recent').filter(x=>x!==id)].slice(0,20)});
      box.querySelector('.music-back').focus({preventScroll:true});
    }
    function group(items,current,action,name){
      const row=el('div','music-group');row.setAttribute('role','group');row.setAttribute('aria-label',name);
      items.forEach((v,i)=>{
        const b=button(v,()=>action(i));b.setAttribute('aria-pressed',String(current===i));row.append(b);
      });
      main.append(row);return row;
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
    let list, filters;
    function scoreRow(r){
      const row=el('div','score-row');
      const open=button('',()=>preview(r),'score-open');
      open.append(el('strong','',r.v.name),el('small','',parts[r.v.family]+'　♩ = '+pieces[r.i][1]+'　›'));
      open.setAttribute('aria-label',r.title+' '+r.v.name+'を開く');
      row.append(open,star(r));return row;
    }
    function results(){
      const terms=normalize(query).split(/\s+/).filter(Boolean);
      filters.hidden=mode!=='all'||terms.length>0;
      list.replaceChildren();
      const ids=day?assigned(day):pieces.map((_,i)=>i);
      const entries=mode==='all'?catalogue:saved(mode).map(id=>catalogue.find(r=>r.id===id));
      const rows=entries.filter(r=>ids.includes(r.i)&&terms.every(t=>r.words.includes(t))&&
        (filters.hidden||((day||Number(r.i>=3)===tab)&&(!filter||filter===r.v.family+1))));
      if(!rows.length){
        list.append(el('p','score-empty',terms.length?'該当する楽譜がありません。曲名や楽器名を短くしてみてください。':
          mode==='favorites'?'楽譜の横の ☆ を押すと、ここに保存できます。':mode==='recent'?'開いた楽譜が新しい順に並びます。':
          day&&!ids.length?'この日の教材はまだ登録されていません。':'このパートの教材はありません。'));
        return;
      }
      if(mode!=='all'){
        for(const r of rows){
          const card=el('section','music-piece');
          card.append(el('strong','',r.title),scoreRow(r));list.append(card);
        }
        return;
      }
      if(terms.length)list.append(el('p','',rows.length+'件の楽譜'+(day?'（この日）':'（曲・基礎練習）')));
      const groups=new Map();
      for(const r of rows){
        const k=r.i<3?r.title:parts[r.v.family]+'　'+r.title;
        if(!groups.has(k))groups.set(k,[]);
        groups.get(k).push(r);
      }
      let previous=-1;
      for(const [name,items] of groups){
        const kind=Number(items[0].i>=3);
        if((day||terms.length)&&previous!==kind)list.append(el('h3','',tabs[kind]));
        previous=kind;
        const card=el('details','music-piece score-group');
        const heading=el('summary');
        heading.append(el('strong','',name),el('small','',items.length+'パート'));
        card.append(heading,...items.map(scoreRow));
        card.open=Boolean(terms.length)||expanded===name;
        card.ontoggle=()=>{if(card.isConnected&&!terms.length){
          if(card.open)expanded=name;else if(expanded===name)expanded=null;
        }};
        list.append(card);
      }
    }
    function library(){
      reset('楽譜と音源');
      const url=libraryUrl();
      const area=el('div','music-library');
      if(member){
        main.append(area,button(day?'この日の教材に戻る':'見本の楽譜・基礎練習を見る',draw,'music-examples'));
        area.append(el('p','','共有先を確認中…'));
        shared.then(ids=>{
          area.replaceChildren();
          if(!ids){
            area.append(el('p','','初回は連絡係から届いた楽譜用リンクで開いてください。'));
            return;
          }
          const [folder,pdf,audio]=ids;
          area.append(el('strong','','朝のマーチ　／　練習用の見本'));
          for(const [id,title,note] of [[pdf,'楽譜を見る ↗','鍵盤 · PDF · 4小節'],[audio,'音源を聴く ↗','WAV · 10秒']]){
            const a=driveLink('https://drive.google.com/file/d/'+id+'/view');
            a.append(el('strong','',title),el('small','',note));
            area.append(a);
          }
          const all=driveLink('https://drive.google.com/drive/folders/'+folder);
          all.textContent='共有フォルダを開く ↗';
          area.append(all,el('p','','共有されたGoogleアカウントで開きます。「アクセス権が必要です」と出たら、アカウントを確認してください。'));
        });
        return;
      }
      if(url){
        const link=driveLink(url);
        link.append(el('strong','','楽譜と音源を開く ↗'),el('small','','Google ドライブ · 平沼アカウント用'));
        area.append(link,el('p','',sample.trial?'次からは下の「楽譜」で直接開けます。':'次からはホームの「楽譜・音源」で直接開けます。'));
      }
      if(adminLibrary&&url){
        const add=driveLink(url,'add');
        add.className='music-add';
        add.textContent='＋ 楽譜・音源を追加 ↗';
        area.append(add);
      }
      const setup=el('details','music-setup');
      setup.open=!url;
      setup.append(el('summary','',url?'接続先を変更':'初回の設定'));
      const field=el('input','library-url');
      field.type='url';field.autocomplete='off';field.spellcheck=false;
      field.placeholder='一覧のURLを貼り付け';
      field.setAttribute('aria-label','楽譜と音源の一覧URL');
      field.value=url;
      const note=el('p','','平沼アカウント用の一覧URLを、このブラウザに保存します。');
      note.setAttribute('role','status');
      const save=button(url?'変更を保存':adding?'保存して追加画面を開く':'保存して楽譜を開く',()=>{
        const next=field.value.trim();
        if(!validUrl(next)){
          note.textContent='Google Apps Script の /exec で終わる一覧URLを確認してください。';
          field.setAttribute('aria-invalid','true');field.focus();return;
        }
        if(!write({...read(),libraryUrl:next}))return;
        updateDock();
        library();
        const link=main.querySelector(adding&&adminLibrary?'.music-add':'.music-drive');
        link.focus({preventScroll:true});
        if(!url)link.click();
      },'primary');
      setup.append(note,field,save);
      if(url)setup.append(button('このブラウザの設定を解除',()=>{
        const d=read();delete d.libraryUrl;
        if(write(d)){updateDock();library();}
      },'music-unlink'));
      area.append(setup,button(day?'この日の教材に戻る':'見本の楽譜・基礎練習を見る',draw,'music-examples'));
      main.append(area);
    }
    function draw(){
      reset(day?'この日の教材（見本）':'練習用の見本');
      if(day){
        const url=libraryUrl();
        if(url){
          const link=driveLink(url);
          link.textContent='楽譜と音源を開く ↗';
          main.append(link);
        }else if(!sample.trial){
          main.append(button(member?'共有の楽譜と音源を開く ›':'楽譜・音源の一覧を設定',library,'music-back'));
        }
      }else main.append(button('‹ 楽譜と音源に戻る',library,'music-back'));
      if(!day)group(['一覧','お気に入り','最近開いた'],['all','favorites','recent'].indexOf(mode),i=>{
        mode=['all','favorites','recent'][i];query='';draw();
      },'楽譜の表示');
      const search=el('input','score-search');search.type='search';
      search.placeholder='曲名・楽器名で検索（例　木琴、Tp2）';
      search.setAttribute('aria-label','曲名・楽器名で検索');
      search.value=query;
      search.oninput=()=>{query=search.value;results();};
      search.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)search.blur();};
      main.append(search);
      const sessions=dates();
      if(day&&!sessions.some(s=>s.予定ID===day.予定ID))sessions.push(day);
      if(sessions.length&&mode==='all')select('練習日',[['','すべての教材'],...sessions.map(s=>[s.予定ID,label(s)])],day?.予定ID||'',v=>{
        day=sessions.find(s=>s.予定ID===v);query='';filter=0;draw();
      });
      if(day&&role==='admin')main.append(button('この日の教材を変更',edit,'music-edit'));
      filters=el('div','score-filters');
      if(!day)filters.append(group(tabs,tab,i=>{tab=i;draw();},'教材の種類'));
      filters.append(group(['すべて',...parts],filter,i=>{filter=i;draw();},'パート'));
      list=el('div','score-list');
      main.append(filters,list);results();
      if(day)main.append(button('すべての教材を見る',()=>{day=null;query='';filter=0;draw();},'music-back'));
      main.append(el('p','','見本の楽譜です。お気に入りと履歴はこのブラウザだけに保存されます。'));
    }
    document.body.append(box);if(showLibrary)library();else draw();box.showModal();
  }
  window.addEventListener('load',()=>{
    document.querySelector('#preview-reset')?.addEventListener('click',()=>{
      try{
        if(!localStorage.getItem(sample.trial?'hiranuma.preview.start.v1':'hiranuma.preview.winter.v1'))localStorage.removeItem(key);
      }catch{ /* 保存が無効なブラウザでは変更なし */ }
    });
  });
  return {openRequested,dayLink,bindDock,settings:()=>open(0,null,true)};
})();
