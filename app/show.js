'use strict';
(async()=>{
  const status=document.getElementById('status'), root=document.getElementById('result');
  const el=(tag,text,cls='')=>{const n=document.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n;};
  const btn=(text,fn)=>{const b=el('button',text);b.onclick=fn;return b;};
  const args=new URLSearchParams(location.hash.slice(1));
  const sid=args.get('s'), k=BandAPI.device('k')||(!/^D\./.test(args.get('k')||'')&&args.get('k'));
  window.addEventListener('hashchange',()=>location.reload());
  let data;
  try{data=await BandAPI.familyCard(k,sid);}
  catch{status.textContent='本番を開けません。共通入口で保護者の登録を確認してください。';return;}
  const session=data.sessions.find(x=>x.予定ID===sid), event=data.events.find(x=>x.予定ID===sid);
  if(!session||!event||!data.members.length){status.textContent='この本番は未公開、またはご家庭の登録を確認できません。';return;}
  status.hidden=true;
  document.querySelector('h1').textContent=event.本番名;
  const place=id=>data.places.find(x=>x.場所ID===id)?.名称||'';
  const day=data.daySchedule.filter(x=>x.予定ID===sid);
  const stage=data.stageItems.filter(x=>x.sessionId===sid).sort((a,b)=>a.order-b.order);
  const maps=data.layouts.filter(x=>x.sessionId===sid);
  let selected=data.members.find(m=>stage.some(s=>s.roles[m.子どもID]))||data.members[0], tab=0;
  const linkMap=s=>maps.find(m=>m.id===s.stage.layoutId);
  function mine(s){return s.roles[selected.子どもID]?.length>0;}
  function part(s) {
    const map=linkMap(s);
    if(!map||!mine(s))return '';
    const people=map.items.filter(r=>r.kind==='person'&&r.label===selected.氏名);
    if(people.length!==1)return '';
    return map.items.find(r=>r.id==='PAIR-'+people[0].id)?.label||'';
  }
  function board(s) {
    const map=linkMap(s), card=el('article',null,'sheet');
    card.append(el('h3',map.name));
    const grid=el('div',null,'positions');
    for(const y of [11,40,69])for(const x of [18,50,82]){
      const person=map.items.find(r=>r.kind==='person'&&r.x===x&&r.y===y);
      if(!person){grid.append(el('span'));continue;}
      const instrument=map.items.find(r=>r.id==='PAIR-'+person.id)?.label;
      const own=!!instrument&&part(s)===instrument;
      const n=el('div',null,'player'+(own?' own':''));
      n.append(el('strong',(own?'★ ':'')+person.label),el('span',instrument));grid.append(n);
    }
    grid.append(el('small','客席側 ↓'));
    const zoom=btn('拡大',()=>{
      const d=el('dialog');d.append(btn('閉じる',()=>d.close()),el('h3',map.name),grid.cloneNode(true));
      d.onclose=()=>d.remove();document.body.append(d);d.showModal();
    });
    const list=el('details');list.append(el('summary','名前と担当の一覧'));
    for(const n of grid.querySelectorAll('.player'))list.append(el('p',n.firstChild.textContent+' ／ '+n.lastChild.textContent));
    card.append(grid,zoom,list);return card;
  }
  function draw(){
    root.replaceChildren();
    const lead=el('section',null,'sheet');
    lead.append(el('strong',session.日付.replace(/-/g,' / ')+'　'+event.会場),el('h2','出演 '+session.開始+'〜'+session.終了),
      el('p','集合 '+session.集合+'　'+place(session.集合場所ID)+'\n解散 '+session.解散+' 予定','times'));
    const people=el('div',null,'choices');
    for(const m of data.members){
      const b=btn(m.氏名,()=>{selected=m;draw();});b.setAttribute('aria-pressed',String(m===selected));people.append(b);
    }
    lead.append(people);
    const parts=stage.filter(mine).map(s=>part(s)|| (s.kind==='MC'?'MC':s.kind));
    lead.append(el('p',selected.氏名+'の担当　'+([...new Set(parts)].join('・')||'原表に個別の担当記載なし'),'focus'));
    root.append(lead);
    const nav=el('nav');
    ['当日の流れ','進行・MC','配置図'].forEach((text,i)=>{
      const b=btn(text,()=>{tab=i;draw();root.querySelector('nav').scrollIntoView();});
      b.setAttribute('aria-pressed',String(i===tab));nav.append(b);
    });root.append(nav);
    if(tab===0){
      const info=el('section',null,'sheet');
      for(const [key,value] of [['衣装',event.衣装],['持ち物',event.子どもの持ち物]])info.append(el('strong',key),el('p',value));
      root.append(info);
      const schedule=el('section',null,'sheet');schedule.append(el('h2','当日の流れ'));
      for(const r of day){
        const a=el('article',null,'time'), where=r.場所自由入力?.trim()||place(r.場所ID);
        a.append(el('strong',r.時刻),el('div',r.内容));if(where)a.lastChild.append(el('small',where));schedule.append(a);
      }
      root.append(schedule,el('section',event.全体連絡,'sheet note'));
    }else if(tab===1){
      const voices=new Map();
      for(const [i,s] of stage.entries()){
        const a=el('article',null,'sheet'+(mine(s)?' active':''));
        a.append(el('strong',(i+1)+'　'+s.kind+(mine(s)?'　★ '+(part(s)||'担当'):'')));
        const names=s.stage.speakerNames;
        if(names.length)a.append(el('h3',names.join('・')));
        for(const line of s.title.split('\n')){
          const label=line.split('　')[0];
          const speech=names.length>1&&line.includes('　')&&!line.startsWith('【');
          if(speech&&!voices.has(label))voices.set(label,voices.size);
          const p=el('p',null,speech?'speech voice'+(voices.get(label)%3):line.startsWith('【')?'cue':'');
          if(speech)p.append(el('strong',label),document.createTextNode(line.slice(label.length)));
          else p.textContent=line;
          a.append(p);
        }
        root.append(a);
      }
    }else{
      root.append(el('p','仮配置です。下が客席側。楽器の番号と立ち位置は当日ご確認ください。'));
      stage.filter(linkMap).forEach(s=>root.append(board(s)));
    }
    root.append(el('p','ご家庭専用のリンクです。ほかの方への転送はお控えください。','fine'));
  }
  draw();
})();
