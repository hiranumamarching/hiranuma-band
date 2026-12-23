(() => {
  const uid = () => crypto.randomUUID();
  const stage = 'ステージ進行';
  const weekdays = '日月火水木金土';
  const weekday = date => weekdays[new Date(date + 'T12:00:00').getDay()];
  function nextDate(date,year) {
    const old = new Date(date + 'T12:00:00');
    const first = new Date(year, old.getMonth(), 1);
    const n = Math.floor((old.getDate()-1)/7);
    first.setDate(1 + (old.getDay()-first.getDay()+7)%7 + n*7);
    if (first.getMonth() !== old.getMonth()) first.setDate(first.getDate()-7);
    return [first.getFullYear(),first.getMonth()+1,first.getDate()].map(v=>String(v).padStart(2,'0')).join('-');
  }
  function suggested(date) {
    const now=new Date();
    now.setHours(0,0,0,0);
    const year=Math.max(now.getFullYear(),Number(date.slice(0,4))+1);
    const candidate=nextDate(date,year);
    return new Date(candidate+'T12:00:00') < now ? nextDate(date,year+1) : candidate;
  }
  function archiveSource([date,,,,,,doc]) {
    const rows=[];
    const flow=(doc.flow||'').replace(/^前日に(.+?)。/,'前日 $1 → ');
    for(const part of flow.split('→').map(x=>x.trim()).filter(Boolean)){
      const text=part.replace(/^前日 /,'');
      const time=text.match(/^(\d{1,2}:\d{2})(?:[〜～]\d{1,2}:\d{2})?\s+/);
      rows.push({scope:'当日進行',種別:'予定',日区分:part.startsWith('前日 ')?'前日':'当日',
        時刻:time?time[1].padStart(5,'0'):'',内容:time?text.slice(time[0].length):text});
    }
    const songs=(doc.songs||'').replace(/(?:^|　+)[0-9０-９]+(?:[.．]\s*|　+)/g,'→');
    for (const 内容 of songs.split(/[→　/]/).map(x=>x.trim()).filter(Boolean)){
      rows.push({scope:stage,種別:/^(楽器紹介|自己紹介|動画・目標発表)$/.test(内容)?'MC':'曲',内容});
    }
    if(doc.mc && !doc.mc.includes('原表')){
      rows.push({scope:stage,種別:'MC',内容:'【要編集・MCの流れ】'+doc.mc});
    }
    const time=(doc.time||'').trim().match(/^(\d{1,2}:\d{2})(?:[〜～](\d{1,2}:\d{2}))?(?:開始)?$/);
    const session=time?{開始:time[1].padStart(5,'0'),終了:time[2]?.padStart(5,'0')||''}:{};
    return {date,doc,rows,session,name:doc.title,venue:doc.venue||'',layouts:[]};
  }
  function sources(data) {
    const saved = data.sessions.filter(s=>s.種別==='本番' && /^\d{4}-\d\d-\d\d$/.test(s.日付)).map(session=>{
      const id=session.予定ID, event=data.events.find(e=>e.予定ID===id)||{};
      return {session,date:session.日付,name:event.本番名||'本番',venue:event.会場||'',
        layouts:data.layouts.filter(l=>l.sessionId===id && l.active!==false),
        rows:data.timelineItems.filter(t=>t.予定ID===id && t.有効!==false && t.内容)
          .sort((a,b)=>Number(a.並び順)-Number(b.並び順))};
    }).sort((a,b)=>b.date.localeCompare(a.date));
    const archive=(data.historicalSchedules||[]).flatMap(m=>m.rows)
      .filter(r=>r[6]?.title && !r[4] && r[0]).map(archiveSource).sort((a,b)=>b.date.localeCompare(a.date));
    // Preserve direct archive selection, prefer the saved schedule for normal creation.
    return saved.concat(archive);
  }
  function materialize(sessionId,source,options) {
    const ids = new Map();
    const layouts = (options.layout ? source.layouts : []).map(l=>{
      const id='LAY-'+uid();
      ids.set(l.id,id);
      let number=0;
      const items=l.items.map(({kind,label,x,y})=>({id:uid(),kind,x,y,memberId:'',
        label:kind==='person'?'奏者'+(++number):label}));
      return {id,sessionId,items,name:l.name,notes:'',active:true};
    });
    const rows=source.rows.filter(t=>t.scope===stage ? options.stage : options.day).map((t,i)=>{
      let info;
      try { info=typeof t.stageJSON==='string'?JSON.parse(t.stageJSON):t.stageJSON; } catch { info=null; }
      const stageJSON=JSON.stringify({layoutId:ids.get(info?.layoutId)||'',speakers:[],prepare:[],microphones:[],changes:''});
      return {項目ID:'TL-'+uid(),予定ID:sessionId,日区分:t.日区分||'当日',時刻:options.times?t.時刻||'':'',
        並び順:i+1,scope:t.scope,種別:t.種別,内容:t.内容,stageJSON,担当:'',担当自由入力:'',場所ID:'',持ち物:'',注意点:'',有効:true};
    });
    return {layouts,rows};
  }
  function open(data,places,create,source) {
    const list=sources(data);
    if(!list.length) return alert('複製できる本番資料がありません。');
    if(!places.length) return alert('先に集合場所を登録してください。');
    const box=document.createElement('dialog');
    box.className='repeat-event';
    box.setAttribute('aria-labelledby','repeat-title');
    box.innerHTML='<form><header><h2 id="repeat-title">過去の本番から作る</h2><button type="button">閉じる</button></header>'+
      '<section><label>複製元<select name="source" aria-describedby="origin-info"></select></label><small id="origin-info" aria-live="polite"></small>'+
      '<label>新しい本番日 <strong></strong><input name="date" type="date" required></label>'+
      '<label>本番名<input name="title" required></label>'+
      '<label>会場<input name="venue"></label><label>集合場所（必須）<select name="place" required></select></label>'+
      '<fieldset><legend>引き継ぐ内容</legend></fieldset><details><summary>複製元の進行と資料を見る</summary><ol></ol><div class="original"></div></details>'+
      '<p>出欠・担当者・振り返り・公開設定は引き継ぎません。配置図は奏者を番号に置き換えます。MCなどの文章に残る名前や日付は編集してください。</p></section>'+
      '<footer><div role="status"></div><button class="primary" type="submit">複製して編集</button></footer></form>';
    const form=box.querySelector('form'), f=form.elements;
    const selected=()=>list[f.source.selectedIndex];
    const choices={};
    for(const key of ['day','stage','layout','times']){
      const label=document.createElement('label'), input=document.createElement('input');
      input.type='checkbox';
      label.append(input,document.createElement('span'));
      box.querySelector('fieldset').append(label);
      choices[key]=input;
    }
    const origin=s=>s.doc?'過去の資料':'登録済みの予定';
    const groups=new Map(), counts=new Map();
    for(const s of list) {
      const type=origin(s);
      if(!groups.has(type)){
        const group=document.createElement('optgroup');group.label=type;
        groups.set(type,group);f.source.append(group);
      }
      const label=s.date.replaceAll('-','/')+'　'+s.name+(s.venue?' · '+s.venue:'');
      const key=type+label, n=(counts.get(key)||0)+1;
      counts.set(key,n);
      groups.get(type).append(new Option(label+(n>1?' #'+n:'')));
    }
    if(source) f.source.selectedIndex=Math.max(0,list.findIndex(s=>s.doc===source));
    f.place.add(new Option('集合場所を選択してください',''));
    for(const p of places) f.place.add(new Option(p.名称,p.場所ID));
    function validate(){
      const date=f.date.value, name=f.namedItem('title').value.trim();
      const same=data.sessions.filter(s=>s.日付===date);
      const duplicate=same.some(s=>s.種別==='本番' && (data.events.find(e=>e.予定ID===s.予定ID)?.本番名||'本番').normalize('NFKC').trim()===name.normalize('NFKC'));
      box.querySelector('strong').textContent=date?'（'+weekday(date)+'）':'';
      box.querySelector('[role=status]').textContent=duplicate?'同じ日・同じ名前の本番があります。':same.length?'この日には他の予定もあります。':'編集だけでは保存・公開されません';
      const valid=!duplicate && !!name && !!date;
      box.querySelector('[type=submit]').disabled=!valid;
      return valid;
    }
    function refresh(){
      const s=selected(), date=suggested(s.date);
      box.querySelector('#origin-info').textContent=[origin(s),s.name,s.venue,'進行 '+s.rows.length+'件','配置図 '+s.layouts.length+'件'].filter(Boolean).join(' · ');
      const min=new Date(s.date+'T00:00:00Z');
      min.setUTCDate(min.getUTCDate()+1);
      f.date.min=min.toISOString().slice(0,10); f.date.value=date;
      f.namedItem('title').value=s.name; f.venue.value=s.venue;
      f.place.value=s.session.場所ID||'';
      if(f.place.selectedIndex<0) f.place.selectedIndex=0;
      const day=s.rows.filter(t=>t.scope!==stage), music=s.rows.filter(t=>t.scope===stage);
      for(const [key,label,count] of [['day','当日の流れ',day.length],['stage','曲・MC',music.length],['layout','配置図',s.layouts.length],['times','時刻',null]]){
        const input=choices[key];
        input.checked=!!count; input.disabled=count===0;
        input.nextSibling.textContent=label+(count===null?'':'　'+count+'件');
      }
      const ol=box.querySelector('ol');
      ol.replaceChildren();
      for(const t of [...day,...music]){
        const item=document.createElement('li');
        item.textContent=(t.時刻||t.種別)+'　'+t.内容;
        ol.append(item);
      }
      const original=box.querySelector('.original');
      original.replaceChildren();
      if(s.doc){
        for(const text of [s.doc.time,s.doc.flow,s.doc.mc,s.doc.stage,s.doc.note]){
          if(!text)continue;
          const line=document.createElement('p');line.textContent=text;original.append(line);
        }
        if(/^https:\/\/(docs|drive)\.google\.com\//.test(s.doc.source)){
          const link=document.createElement('a');
          link.href=s.doc.source;link.target='_blank';link.rel='noopener noreferrer';
          link.textContent='本番資料の原表を開く ↗';original.append(link);
        }
      }
      ol.parentNode.hidden=!s.rows.length&&!s.doc;
      const help=box.querySelector('section > p');
      help.textContent=(s.doc?'MC要約がある場合は曲順の末尾に入ります。内容と順番を確認してください。配置・転換の記述は参照用です。':'配置図の奏者は番号に置き換えます。文章中の名前を確認してください。')+' 出欠・担当者・公開設定は引き継ぎません。';
      validate();
    }
    f.source.onchange=refresh;
    form.oninput=validate;
    form.onsubmit=e=>{
      e.preventDefault();
      if(!validate()) return;
      const source=selected(), options=Object.fromEntries(Object.entries(choices).map(([k,v])=>[k,v.checked]));
      box.close();
      create({date:f.date.value,name:f.namedItem('title').value.trim(),venue:f.venue.value.trim(),place:f.place.value,
        times:options.times?source.session:null,build:id=>materialize(id,source,options)});
    };
    box.querySelector('header button').onclick=()=>box.close();
    box.onclose=()=>box.remove();
    document.body.append(box);
    refresh(); box.showModal();
  }
  window.RepeatEvent={open};
})();
