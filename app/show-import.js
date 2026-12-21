'use strict';
const ShowImport = (() => {
  const active = x => [true,1,'1','true','○'].includes(x.在籍);
  function check(ok, message) { if (!ok) throw Error(message); }
  function resolve(db, p, chosen=[]) {
    check(p.version===1 && /^20\d\d-\d\d-\d\d$/.test(p.date) && p.names.length &&
      p.times.length===4 && p.stage.length && p.maps.length && p.day.length, '本番データを確認してください。');
    check(p.day.every(([time,label,where])=>/^([01]\d|2[0-3]):[0-5]\d$/.test(time) && label && [0,1,2].includes(where))
      && p.maps.every(m=>m.name && m.parts.length && m.parts.every(r=>[18,50,82].includes(r.x) && [11,40,69].includes(r.y) && r.part)
        && new Set(m.parts.map(r=>r.x+'-'+r.y)).size===m.parts.length)
      && p.stage.every(s=>s.text && (s.map===undefined || p.maps[s.map])),'当日・進行・配置の形式を確認してください。');
    const members = db.masters.members.filter(active);
    const cast = p.names.map((name,i)=>{
      const found = members.filter(m=>chosen[i]!=null?m.子どもID===chosen[i]:m.氏名===name);
      check(found.length===1,'出演者の対応を選んでください。');
      return found[0];
    });
    check(new Set(cast.map(m=>m.子どもID)).size===cast.length && new Set(cast.map(m=>m.氏名)).size===cast.length,'出演者または表示名が重複しています。');
    const families = [...new Set(cast.map(m=>m.家庭ID))].map(id=>{
      const matches=db.invites.households.filter(h=>h.id===id);
      const h=matches[0];
      check(id && db.masters.households.some(x=>x.家庭ID===id && active(x)) && matches.length===1 && h.name &&
        (db.deviceAccess || (h.token && db.invites.households.filter(x=>x.token===h.token).length===1)),'在籍家庭と招待URLを確認してください。');
      return {...h, people:members.filter(m=>m.家庭ID===id)};
    });
    const place=name=>db.masters.places.filter(r=>r.名称===name && ![false,'false','0',0].includes(r.有効));
    const school=place(p.school), venue=place(p.venue);
    check(school.length===1 && venue.length<=1,'集合場所または会場を確認してください。');
    check(venue.length || !db.masters.places.some(r=>r.名称===p.venue),'会場が非表示です。');
    const month=p.date.slice(0,7), id='SHOW-'+p.date.replaceAll('-','');
    const other=db.sessions.filter(s=>s.予定ID!==id && s.月ID===month);
    check(!db.sessions.some(s=>s.日付===p.date && s.予定ID!==id),'同じ日の予定があります。重複登録せず停止しました。');
    const monthRow=db.months.find(m=>m.月ID===month);
    const blocked=other.some(s=>s.確定状態!=='公開' || monthRow?.状態!=='公開');
    const sid=school[0].場所ID, vid=venue[0]?.場所ID;
    const [集合,開始,終了,解散]=p.times;
    const session={予定ID:id,月ID:month,日付:p.date,種別:'本番',集合,開始,終了,解散,
      場所ID:vid,集合場所ID:sid,実施有無_am:'実施',実施有無_pm:'なし',staffing_am:'未定'};
    const event={予定ID:id,本番名:p.title,会場:p.venue,衣装:p.costume,子どもの持ち物:p.bring,
      全体連絡:'出演者　'+p.names.join('、')+'\n楽器を音楽室へ戻し次第、解散。\n使用器材　'+p.equipment};
    const layouts=p.maps.map((map,i)=>({
      id:id+'-L'+i,sessionId:id,name:map.name,active:true,notes:'仮配置。下が客席側です。楽器番号と立ち位置は当日確認してください。',
      items:map.parts.flatMap(({who,part,x,y},j)=>{
        const key='P'+j;
        return [{id:key,kind:'person',label:cast[who].氏名,memberId:cast[who].子どもID,x,y},
          {id:'PAIR-'+key,kind:'instrument',label:part,memberId:'',x,y:y+13}];
      })
    }));
    const row=(i,text,kind,stage,time='',place='',assigned=[])=>({
      予定ID:id,項目ID:id+(time?'-D':'-T')+i,日区分:'当日',並び順:i+1,有効:true,
      scope:time?'当日進行':'ステージ進行',時刻:time,場所ID:place,種別:kind,内容:text,
      担当:assigned.map(n=>cast[n].子どもID).join(','),stageJSON:JSON.stringify(stage)
    });
    const items=p.day.map(([time,label,where],i)=>row(i,label,'予定',{},time,[ '',sid,vid ][where]));
    p.stage.forEach(({kind,text,map,speakers=[]},i)=>{
      const players=map===undefined?[]:p.maps[map].parts.map(r=>r.who);
      items.push(row(i,text,kind,{speakers:speakers.map(n=>cast[n].子どもID),layoutId:layouts[map]?.id||''},'','',players));
    });
    const current=db.sessions.find(s=>s.予定ID===id);
    const published=current?.確定状態==='公開' && monthRow?.状態==='公開';
    const todo=[];
    const conflict='同じ本番に異なるデータがあります。上書きせず停止しました。';
    const equal=(a,b)=>Object.keys(b).every(k=>String(a[k]??'')===String(b[k]??''));
    if(!monthRow)todo.push(['admin_create_month',{monthId:month,generateSaturdays:false}]);
    if(!vid)todo.push(['admin_save_place',{name:p.venue}]);
    if(current)check(equal(current,session),conflict);
    else todo.push(['admin_save_sessions',{records:[session]}]);
    const old=db.events.find(e=>e.予定ID===id);
    if(old)check(equal(old,event),conflict);
    else todo.push(['admin_save_event',{records:[event]}]);
    const oldMaps=db.layouts.filter(m=>m.sessionId===id);
    if(oldMaps.length)check(oldMaps.length===layouts.length && layouts.every(m=>oldMaps.some(x=>x.id===m.id &&
      m.name===x.name && x.notes===m.notes && x.items.length===m.items.length && m.items.every((r,i)=>equal(x.items[i],r)))),conflict);
    else todo.push(['admin_save_layouts',{records:layouts}]);
    const prior=db.timelineItems.filter(r=>r.予定ID===id);
    if(prior.length)check(prior.length===items.length && items.every(({stageJSON,...r})=>prior.some(x=>{
      if(!equal(x,r))return false;
      const a=JSON.parse(x.stageJSON), b=JSON.parse(stageJSON);
      return (a.layoutId||'')===(b.layoutId||'') && JSON.stringify(a.speakers||[])===JSON.stringify(b.speakers||[]);
    })),conflict);
    else todo.push(['admin_save_timeline_items',{records:items}]);
    check(!published||!todo.length,conflict);
    return {id,month,blocked,published,todo,cast,families,items,layouts,session,event,revision:db._revision};
  }
  function verify(plan,h,d) {
    const same=(a,b)=>a.length===b.length && a.every(x=>b.includes(x));
    check(d._revision===plan.revision,'照合中に更新がありました。');
    const ids=h.people.map(m=>m.子どもID);
    check(same(ids,d.members.map(m=>m.子どもID)) && h.people.every(m=>d.members.some(x=>x.子どもID===m.子どもID && x.氏名===m.氏名)) &&
      d.sessions.length===1 && d.sessions[0].予定ID===plan.id && Object.keys(plan.event).every(key=>d.events[0]?.[key]===plan.event[key]) &&
      ['日付','集合','開始','終了','解散'].every(k=>d.sessions[0][k]===plan.session[k]),'家庭または日程の照合に失敗しました。');
    const stages=plan.items.filter(r=>r.scope==='ステージ進行'), day=plan.items.filter(r=>r.scope==='当日進行');
    check(d.daySchedule.length===day.length && day.every(r=>d.daySchedule.some(x=>x.項目ID===r.項目ID && x.内容===r.内容 && x.時刻===r.時刻 && x.場所ID===r.場所ID)) &&
      d.layouts.length===plan.layouts.length && plan.layouts.every(m=>d.layouts.some(l=>l.id===m.id && l.items.length===m.items.length &&
        m.items.every((r,i)=>['id','label','x','y','kind'].every(k=>r[k]===l.items[i][k])))),'予定または配置図が一致しません。');
    check(d.stageItems.length===stages.length && stages.every(r=>{
      const item=d.stageItems.find(x=>x.id===r.項目ID), stage=JSON.parse(r.stageJSON);
      const own=[...new Set([...stage.speakers,...r.担当.split(',')].filter(x=>ids.includes(x)))];
      return item && item.title===r.内容 && item.stage.layoutId===stage.layoutId && same(own,Object.keys(item.roles));
    }),'進行または担当が一致しません。');
  }
  return {resolve,verify,active};
})();

(async function start() {
  const $=id=>document.getElementById(id), file=$('file'), box=$('result');
  const status=t=>{$('status').textContent=t;};
  const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
  const api=BandAPI.create('a');
  if(!api.hasToken || !BandAPI.isProduction(api))return status('同じブラウザで運用版の管理者招待URLを開き、ここを再読み込みしてください。');
  const fail=e=>{box.replaceChildren();status(e.message+'　再読み込みして保存状態を確認してください。');};
  let db,p,chosen=[];
  async function read() {
    db=await api.request('admin_bootstrap');
    if(db.performanceVersion!==2)throw Error('運用版のバージョンが異なります。');
    api.acceptRevision(db._revision);
  }
  function button(text,fn) {
    const b=el('button',text);
    b.onclick=async()=>{file.disabled=true;box.replaceChildren();try{await fn();}catch(e){fail(e);}};
    box.append(b);
  }
  async function links(plan) {
    const buttons=[];
    for(const h of plan.families) {
      status('家庭ごとの表示を確認中　'+(buttons.length+1)+' / '+plan.families.length);
      ShowImport.verify(plan,h,db.deviceAccess
        ? await BandAPI.access('access_card',{subject:h.id,sessionId:plan.id},'a')
        : await BandAPI.familyCard(h.token,plan.id));
      if(db.deviceAccess){buttons.push(h.id);continue;}
      const url=new URL('show.html',location.href);
      url.hash=new URLSearchParams({s:plan.id,k:h.token}).toString();
      const row=el('section','');row.className='sheet';
      const who=plan.cast.filter(m=>m.家庭ID===h.id).map(m=>m.氏名).join('・');
      const copy=el('button','この家庭のリンクをコピー');
      copy.onclick=async()=>{try{await navigator.clipboard.writeText(url.href);copy.textContent='コピーしました';}
        catch{const field=el('textarea','');field.readOnly=true;field.value=url.href;row.append(field);field.select();}};
      row.append(el('h2',h.name),el('p',who),copy);
      buttons.push(row);
    }
    if(db.deviceAccess){
      status(p.title+'　'+buttons.length+'家庭を確認しました。登録済みの保護者には共通入口を案内してください。');
      const field=el('input','');field.readOnly=true;field.value=new URL('./',location.href).href;
      box.replaceChildren(field);return;
    }
    status(p.title+'　'+buttons.length+'家庭の表示を照合しました。各家庭へ個別に送ってください。リンクには家庭の招待権限が含まれます。転送・グループ共有は避けてください。');
    box.replaceChildren(...buttons);
  }
  function show() {
    box.replaceChildren();
    const panel=el('section','');panel.className='sheet';
    panel.append(el('h2',p.date+'　'+p.title),el('p',p.venue+'　'+p.times[1]+'〜'+p.times[2]),
      el('p','当日 '+p.day.length+'件 ／ 進行 '+p.stage.length+'件 ／ 配置図 '+p.maps.length+'曲'));
    const roster=db.masters.members.filter(ShowImport.active);
    p.names.forEach((name,i)=>{
      const label=el('label',name), select=el('select','');
      const exact=roster.filter(m=>m.氏名===name);
      select.add(new Option('対応を選択',''));
      roster.forEach(m=>select.add(new Option(m.氏名+' ／ '+(db.invites.households.find(h=>h.id===m.家庭ID)?.name||'招待なし'),m.子どもID)));
      select.value=chosen[i]??(exact.length===1?exact[0].子どもID:'');
      select.onchange=()=>{chosen[i]=select.value;show();};label.append(select);panel.append(label);
    });
    box.append(panel);
    let plan;
    try{plan=ShowImport.resolve(db,p,chosen);}catch(e){status(e.message);return;}
    status('出演者 '+plan.cast.length+'名 ／ '+plan.families.length+'家庭。名簿と家庭の対応をご確認ください。');
    if(plan.published)return button('公開済みの本番と家庭別リンクを照合',()=>links(plan));
    if(plan.todo.length) {
      panel.append(el('p','登録した予定は公開前も出欠入力欄に表示される場合があります。登録先は運用版です。'));
      button('本番を下書きに登録',async()=>{
        for(let i=0;i<7;i++){
          const step=plan.todo[0];
          if(!step)break;
          status('下書きを登録中…');
          const saved=await api.request(...step);
          await read();
          if(saved._revision!==db._revision)throw Error('登録中に別の更新がありました。');
          plan=ShowImport.resolve(db,p,chosen);
        }
        show();
      });
    } else if(plan.blocked)status('同じ月にほかの未公開予定があります。月全体の公開は停止しました。');
    else {
      panel.append(el('p','公開後は運用版の全在籍家庭・先生に進行、話者名、配置図が表示されます。個人担当の強調は家庭ごとです。'));
      button('ほかに未公開予定がないことを再確認して公開',async()=>{
        status('登録内容を照合中…');
        const previous=db._revision;
        await read();
        const next=ShowImport.resolve(db,p,chosen);
        if(previous!==db._revision || next.blocked || next.todo.length || next.published)return show();
        await api.request('admin_publish_month',{monthId:next.month});
        await read();
        const done=ShowImport.resolve(db,p,chosen);
        if(!done.published)throw Error('公開を確認できません。');
        await links(done);
      });
    }
  }
  try{
    await read();status('管理者で接続しました。');file.disabled=false;
    file.onchange=async()=>{
      if(!file.files[0])return;
      file.disabled=true;
      try{chosen=[];p=JSON.parse(await file.files[0].text());show();}catch(e){fail(e);}
    };
  }catch(e){fail(e);}
})();
