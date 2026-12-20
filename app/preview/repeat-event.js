(() => {
  const uid = () => crypto.randomUUID();
  const stage = 'ステージ進行';
  const weekdays = '日月火水木金土';
  const weekday = date => weekdays[new Date(date + 'T12:00:00').getDay()];
  function nextDate(date) {
    const old = new Date(date + 'T12:00:00');
    const first = new Date(old.getFullYear()+1, old.getMonth(), 1);
    const n = Math.floor((old.getDate()-1)/7);
    first.setDate(1 + (old.getDay()-first.getDay()+7)%7 + n*7);
    if (first.getMonth() !== old.getMonth()) first.setDate(first.getDate()-7);
    return [first.getFullYear(),first.getMonth()+1,first.getDate()].map(v=>String(v).padStart(2,'0')).join('-');
  }
  function sample(date, name, venue, songs) {
    const layouts = songs.map((song,i)=>({
      id:'sample'+i, name:song, items:['ドラム','鍵盤','金管','金管'].flatMap((label,j)=>{
        const x=17+j*22, y=30+((j+i)%2)*24;
        return [{kind:'person',x,y},{kind:'instrument',label,x,y:y+15}];
      })
    }));
    const rows = ['集合・出欠確認','楽器運び','音出し','本番','片付け・解散'].map((内容,i)=>({
      内容, 時刻:['13:00','13:15','13:40','14:00','14:30'][i], 種別:'予定', scope:'当日進行'
    }));
    rows.push({scope:stage,種別:'MC',内容:'こんにちは。最初の曲は「'+songs[0]+'」です。'});
    songs.forEach((内容,i)=>rows.push({scope:stage,種別:'曲',内容,stageJSON:{layoutId:layouts[i].id}}));
    rows.push({scope:stage,種別:'MC',内容:'最後までお聴きいただき、ありがとうございました。'});
    return {date,name,venue,layouts,rows,sample:true,session:{集合:'13:00',開始:'14:00',終了:'14:20',解散:'14:30'}};
  }
  function sources(data) {
    const saved = data.sessions.filter(s=>s.種別==='本番' && /^\d{4}-\d\d-\d\d$/.test(s.日付)).map(session=>{
      const id=session.予定ID, event=data.events.find(e=>e.予定ID===id)||{};
      return {session,date:session.日付,name:event.本番名||'本番',venue:event.会場||'',
        layouts:data.layouts.filter(l=>l.sessionId===id && l.active!==false),
        rows:data.timelineItems.filter(t=>t.予定ID===id && t.有効!==false && t.内容)
          .sort((a,b)=>Number(a.並び順)-Number(b.並び順))};
    }).sort((a,b)=>b.date.localeCompare(a.date));
    return saved.concat([
      sample('2026-07-18','納涼祭','公園広場',['夏のマーチ','花火のリズム']),
      sample('2026-11-01','区民祭り','屋外ステージ',['風のファンファーレ','秋の行進曲','フィナーレ']),
      sample('2026-12-19','クリスマスコンサート','ホール',['冬の星空','鈴のマーチ'])
    ]);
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
  function open(data,places,create) {
    const list=sources(data);
    const box=document.createElement('dialog');
    box.className='repeat-event';
    box.setAttribute('aria-labelledby','repeat-title');
    box.innerHTML='<form><header><h2 id="repeat-title">前年の本番から作る</h2><button type="button">閉じる</button></header>'+
      '<section><label>複製元<select name="source"></select></label>'+
      '<label>新しい本番日 <strong></strong><input name="date" type="date" required></label>'+
      '<label>本番名<input name="title" required></label>'+
      '<details><summary>会場と集合場所を確認</summary><label>会場<input name="venue"></label><label>集合場所<select name="place"></select></label></details>'+
      '<fieldset><legend>引き継ぐ内容</legend></fieldset><details><summary>前年の進行を見る</summary><ol></ol></details>'+
      '<p>出欠・担当者・振り返りは引き継ぎません。配置図は奏者を番号に置き換えます。MCなどの文章に残る名前や日付は編集してください。</p></section>'+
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
    for(const s of list) f.source.add(new Option(s.date.replaceAll('-','/')+'　'+s.name+(s.sample?'（見本）':'（端末）')));
    for(const p of places) f.place.add(new Option(p.名称,p.場所ID));
    function validate(){
      const date=f.date.value, name=f.namedItem('title').value.trim();
      const same=data.sessions.filter(s=>s.日付===date);
      const duplicate=same.some(s=>s.種別==='本番' && (data.events.find(e=>e.予定ID===s.予定ID)?.本番名||'本番').trim()===name);
      box.querySelector('strong').textContent=date?'（'+weekday(date)+'）':'';
      box.querySelector('[role=status]').textContent=duplicate?'同じ日・同じ名前の本番があります。':same.length?'この日には他の予定もあります。':'次の画面で確認して「下書きを保存」';
      return !(box.querySelector('[type=submit]').disabled=duplicate||!name||!date);
    }
    function refresh(){
      const s=selected(), date=nextDate(s.date);
      f.date.min=date.slice(0,4)+'-01-01'; f.date.max=date.slice(0,4)+'-12-31'; f.date.value=date;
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
      ol.parentNode.hidden=!s.rows.length;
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
