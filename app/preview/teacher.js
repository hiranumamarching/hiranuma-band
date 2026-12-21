'use strict';
(() => {
  const api = BandAPI.create('t');
  const $ = id => document.getElementById(id);
  const state = { data: undefined, monthId: '', draft: new Map(), busy: false };
  const apiSlot = slot => ({ am: '午前', pm: '午後', 終日: '終日' }[slot] || slot);
  const todayJP = () => new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  const past = s => s['日付'] < todayJP();
  const slots = s => ['am','pm'].filter(k=>needsTeacherInput(s,k));
  const answer = (s,k) => currentValue(s['予定ID'],k) ?? existingValue(s['予定ID'],k);
  const openedMonths = new Set();
  let receipt='';
  const monthKey = value => String(value || '').trim().slice(0, 7);
  function preferredMonth(list) {
    const keys = list.map(m => monthKey(m['月ID'])).sort();
    const current = todayJP().slice(0,7);
    return keys.includes(state.monthId) ? state.monthId : keys.find(key => key >= current) || keys.at(-1) || '';
  }
  const monthLabel = monthId => monthKey(monthId).replace('-', '年') + '月';
  const months = () => (state.data?.months || []).slice().sort((a, b) => monthKey(a['月ID']).localeCompare(monthKey(b['月ID'])));
  const monthSessions = () => (state.data?.sessions || []).filter(s => monthKey(s['月ID']) === monthKey(state.monthId)).sort((a, b) => a['日付'].localeCompare(b['日付']));
  function el(tag, text, className) { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (className) node.className = className; return node; }
  function button(label, click, selected, className) { const node = el('button', label, className); node.type = 'button'; node.addEventListener('click', click); if (selected !== undefined) node.setAttribute('aria-pressed', String(selected)); return node; }
  function message(text, error = false) { $('message').textContent = text; $('message').className = error ? 'error' : ''; $('message').setAttribute('role', error ? 'alert' : 'status'); }
  function isPracticeSlot(session, slot) { if (session['種別'] === '本番') return true; const value = session[`実施有無_${slot}`] || session[`実施_${slot}`]; return value !== 'なし' && value !== '実施しない' && value !== false; }
  function needsTeacherInput(session, slot) { return session['種別'] !== '自主練' && session['種別'] !== '本番' && isPracticeSlot(session, slot) && session[`staffing_${slot}`] !== '自主練'; }
  function availabilityKey(sessionId, slot) { return `${sessionId}|${slot}`; }
  function currentValue(sessionId, slot) { const key = availabilityKey(sessionId, slot); return state.draft.has(key) ? state.draft.get(key) : undefined; }
  function existingValue(sessionId, slot) { return (state.data.availability || []).find(row => row['予定ID'] === sessionId && row['枠'] === apiSlot(slot))?.['可否'] || ''; }
  function setValue(sessionId, slot, value) { const key = availabilityKey(sessionId, slot);
    if (value === existingValue(sessionId, slot)) state.draft.delete(key);
    else state.draft.set(key,value);
    receipt=''; message(''); updateSaveState(); }
  function renderMonths() {
    const wrap = $('months'); wrap.replaceChildren();
    for (const month of months()) wrap.append(button(monthLabel(month['月ID']), () => { receipt=''; message(''); state.monthId = monthKey(month['月ID']); render(); }, monthKey(state.monthId) === monthKey(month['月ID'])));
    if (!months().length) wrap.append(el('p', '対象月はまだありません。', 'muted'));
  }
  function slotCell(session, slot, label) {
    const cell = el('td', undefined, 'teacher-slot-cell');
    if (!isPracticeSlot(session, slot)) { cell.append(el('span', '練習なし', 'cell-state')); return cell; }
    if (!needsTeacherInput(session, slot)) {
      cell.append(el('span', session['種別'] === '本番' ? '本番' : '自主練', 'cell-state'));
      return cell;
    }
    const draft = currentValue(session['予定ID'], slot);
    let value = draft === undefined ? existingValue(session['予定ID'], slot) : draft;
    const choices = el('div', undefined, 'answer-buttons');
    const empty=past(session)?'記録なし':'未回答';
    const status = el('small', value ? '' : empty,'answer-status');
    cell.append(status);
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', `${session['日付']} ${label}の可否`);
    for (const [id, symbol, accessibleName] of [['○', '○', '参加可'], ['×', '×', '不可']]) {
      const node = button(symbol, () => {
        if (state.busy) return;
        value = value === id ? '' : id;
        status.textContent = value ? '' : empty;
        setValue(session['予定ID'], slot, value);
        choices.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item.dataset.value === value && value !== '')));
      }, value === id, 'answer-choice');
      node.dataset.value = id;
      node.setAttribute('aria-label', `${session['日付']} ${label} ${accessibleName}`);
      choices.append(node);
    }
    cell.append(choices);
    return cell;
  }
  function renderSession(session) {
    const row = el('tr', undefined, 'teacher-day-row');
    row.id='answer-'+session['予定ID'];
    const day = ['日', '月', '火', '水', '木', '金', '土'][new Date(session['日付']).getUTCDay()];
    const dateCell = el('th', undefined, 'teacher-day-date'); dateCell.scope = 'row';
    dateCell.append(el('span', `${session['日付'].slice(5).replace('-', '/')}（${day}）`));
    const times = session['開始'] && session['終了'] ? `${session['開始']}–${session['終了']}` : '';
    if (session['種別'] === '通常練習') {
      const placeName = id => (state.data.places || []).find(item => item['場所ID'] === id)?.['名称'] || '未設定';
      dateCell.append(el('small', placeName(session['場所ID']), 'teacher-practice-place'));
      if (session['集合場所ID']) dateCell.append(el('small', '集合 ' + placeName(session['集合場所ID'])));
      if (times) dateCell.append(el('small', times));
    } else {
      const place = eventFor(session)?.['会場'] || session['場所名'] || (state.data.places || []).find(item => item['場所ID'] === session['場所ID'])?.['名称'] || '';
      const info = [place, times].filter(Boolean).join(' · ');
      if (info) dateCell.append(el('small', info));
    }
    row.append(dateCell);
    if (session['種別'] === '本番' || session['種別'] === '自主練') {
      const stateCell = el('td', (session['実施有無_am'] === 'なし' && (session['種別'] === '本番' || session['実施有無_pm'] === 'なし') ? '中止' : session['種別']) + '・回答不要', 'cell-state merged-state'); stateCell.colSpan = 2; row.append(stateCell);
      return row;
    }
    row.append(slotCell(session, 'am', '午前'), slotCell(session, 'pm', '午後'));
    return row;
  }
  const menu = [['📝','参加可否','午前・午後'],['📅','予定確認','時間・場所'],['🎺','本番','MC・配置図']];
  let view=0;
  const selectedMonths=[null, window.WinterSample?.month];
  function selectView(index) {
    receipt='';
    selectedMonths[view]=state.monthId;
    view=index;
    state.monthId=selectedMonths[view] || preferredMonth(months());
    message('');
    render();
    window.scrollTo(0,0);
  }
  $('pending-answers').onclick=()=>selectView(0);
  function switchMenu() {
    document.querySelector('header h1').textContent=menu[view][1];
    $('tabs').replaceChildren(...menu.map(([icon,title,hint],i)=>{
      const b=button('',()=>selectView(i),view===i);
      const symbol=el('span',icon);
      symbol.setAttribute('aria-hidden','true');
      b.append(symbol,el('strong',title),el('small',hint));
      return b;
    }));
    document.querySelector('.teacher-card').hidden=view!==0;
    document.querySelector('.save-bar').hidden=view!==0;
    document.querySelector('.teacher-month').hidden=view===2;
  }
  function eventFor(s) {
    return state.data.performances.events.find(e=>e['予定ID']===s['予定ID']);
  }
  function jumpToAnswer(s) {
    selectedMonths[0]=monthKey(s['月ID']);
    if (past(s)) openedMonths.add(selectedMonths[0]);
    selectView(0);
    const row=$('answer-'+s['予定ID']);
    row.classList.add('answer-target');
    row.tabIndex=-1;
    row.focus({preventScroll:true});
    row.scrollIntoView({block:'center'});
  }
  window.WinterSample.badgeCount=()=>monthSessions().filter(s=>!past(s)&&slots(s).some(k=>!existingValue(s['予定ID'],k))).length;
  function schedule(wrap,sessions) {
    if (sessions.some(s=>s['確定状態']!=='公開')) wrap.append(el('p','「候補」はまだ決定していない日程です。','muted'));
    for (const s of sessions) {
      const event=eventFor(s);
      const place=id=>state.data.places.find(p=>p['場所ID']===id)?.['名称'] || '未定';
      const live=s['確定状態']==='公開';
      const card=el('article',undefined,'card teacher-info');
      const cancelled=!isPracticeSlot(s,'am') && !isPracticeSlot(s,'pm') || s['種別']==='本番' && s['実施有無_am']==='なし';
      card.append(el('span',cancelled?'中止・休み':live?'公開済み':'候補（未確定）',cancelled || !live?'teacher-status tentative':'teacher-status'),
        el('h2',MonthView.date(s['日付']).label+'　'+(event?.['本番名'] || s['種別'])));
      if (!cancelled) {
        card.append(el('p',(s['開始']||'未定')+' 〜 '+(s['終了']||'未定')+'　'+(event?event['会場']||'会場未定':place(s['場所ID']))));
        if (s['集合'] || s['解散']) card.append(el('p','集合 '+(s['集合']||'未定')+'　解散 '+(s['解散']||'未定')));
        const meet=event?s['場所ID']:s['集合場所ID'];
        if (meet) card.append(el('p','集合場所　'+place(meet)));
        const keys=slots(s);
        if (keys.length) {
          const dirty=keys.some(k=>currentValue(s['予定ID'],k)!==undefined);
          const summary=keys.map(k=>apiSlot(k)+' '+(answer(s,k)||(past(s)?'記録なし':'未回答'))).join('　');
          const label=past(s)?'過去の回答を確認・変更':keys.some(k=>!answer(s,k))?'この日の参加可否を回答':'回答を確認・変更';
          card.append(el('p',summary+(dirty?'（未保存）':''),'teacher-reply'),
            button(label,()=>jumpToAnswer(s),undefined,'answer-link'));
        }
        if (event) card.append(button('本番の流れ・配置図を見る',()=>{
          selectView(2); $(s['予定ID']+'-concert')?.scrollIntoView();
        }));
      }
      const required=slots(s), missing=required.some(k=>!answer(s,k));
      const dirty=required.some(k=>currentValue(s['予定ID'],k)!==undefined);
      const label=cancelled?'休み':dirty?'未保存':past(s)?'終了':!required.length?'回答不要':missing?'未回答':'回答済';
      wrap.append(MonthView.fold(s,card,label,missing&&!past(s),live?'':'候補'));
    }
  }
  function teacherLayout(layout) {
    // The default sample contains instructions for the administrator's editor.
    return layout.notes==='位置と楽器を編集して保存できます。' ? {...layout,notes:''} : layout;
  }
  async function openPrint(id,trigger,only='') {
    trigger.disabled=true;
    try {
      // Refresh published material without clearing any unsaved availability.
      const latest=await api.request('teacher_bootstrap');
      if (!trigger.isConnected) return;
      const data=latest.performances;
      const s=latest.sessions.find(r=>r['予定ID']===id);
      const event=data.events.find(r=>r['予定ID']===id);
      if (!s || !event || s['実施有無_am']==='なし') throw Error('本番が中止または非公開になりました。');
      printPreview(s,event,data,trigger,only);
    } catch(error) {
      message('印刷用の内容を開けません。'+error.message,true);
      $('message').scrollIntoView();
    } finally { trigger.disabled=false; }
  }
  function printPreview(s,event,data,trigger,only) {
    const id=s['予定ID'], top=window.scrollY;
    const stage=data.stageItems.filter(t=>t.sessionId===id && t.day!=='前日').sort(BandShared.stageOrder);
    const layouts=data.layouts.filter(l=>l.sessionId===id).map(teacherLayout);
    const root=el('section',undefined,'tp');
    const controls=el('div',undefined,'tp-actions');
    const close=()=>{
      document.removeEventListener('keydown',escape);
      root.remove();
      document.body.classList.remove('teacher-printing');
      trigger.focus({preventScroll:true}); window.scrollTo(0,top);
    };
    const escape=e=>{if(e.key==='Escape')close();};
    const back=button('‹ 戻る',close);
    const print=button('印刷・PDF保存',()=>window.print(),undefined,'primary');
    controls.append(back,print);
    const options=el('section',undefined,'tp-options');
    const title=event['本番名']||'本番';
    options.append(el('strong',title),el('p','印刷する内容を選んでください。'));
    const choices=el('div',undefined,'tp-choices');
    const status=el('small');
    status.setAttribute('role','status');
    options.append(choices);
    root.append(controls,options);
    const sheets=[];
    function choice(parent,text) {
      const label=el('label'),input=el('input');
      input.type='checkbox'; input.checked=!only;
      label.append(input,el('span',text));parent.append(label);
      return input;
    }
    function sheet(name,check) {
      const page=el('article',undefined,'tp-page');
      page.append(el('small',s['日付']+'　'+title+'　｜　先生用・見本'),el('h2',name));
      sheets.push({page,check});root.append(page);
      return page;
    }
    function row(parent,key,body) {
      const line=el('div',undefined,'tp-row');
      line.append(el('strong',key),el('span',body||'未定'));parent.append(line);
    }
    const day=sheet('当日の流れ',choice(choices,'当日の流れ'));
    const place=data.places.find(p=>p['場所ID']===s['場所ID']);
    row(day,'集合',[s['集合']||'時刻未定',place?.['名称']||'場所未定'].join('　'));
    row(day,'本番',(s['開始']||'未定')+' 〜 '+(s['終了']||'未定')+'　'+(event['会場']||'会場未定'));
    row(day,'解散',s['解散']);
    const items=data.daySchedule.filter(t=>t['予定ID']===id && t['日区分']!=='前日').sort(BandShared.compareTimeline);
    if (items.length) day.append(el('h3','タイムテーブル'));
    for (const t of items) row(day,t['時刻']||'未定',[t['内容']||t['種別'],BandShared.timelinePlace(t,data.places)].filter(Boolean).join('　／　'));
    if (stage.length) day.append(el('h3','ステージの順番'));
    const script=stage.some(t=>t.kind==='MC') ? sheet('MC台本',choice(choices,'MC台本')) : null;
    let song=0,mc=0;
    const maps=[];
    for (const t of stage) {
      if (t.kind==='MC') {
        const cue='MC '+(++mc);
        const label=window.WinterSample?.mcLines.find(c=>c.id===t.id && c.text===t.title)?.label;
        const who=t.stage.speakerNames.join('、')||'担当未定';
        row(day,cue,[label,who].filter(Boolean).join('　'));
        const part=el('section',undefined,'tp-mc');
        part.append(el('strong',cue+'　'+who),el('p',t.title||'台本未入力'));
        if(SantaLines.active(t))SantaLines.render(part.lastChild,t.title);
        script.append(part);
      } else {
        const key=t.kind==='曲'? (++song)+'曲目':t.kind;
        row(day,key,t.title);
        if (script) script.append(el('div',key+'　'+t.title,'tp-step'));
        if (t.kind==='曲') {
          const layout=layouts.find(l=>l.id===t.stage.layoutId);
          if (layout || (window.WinterSample && id==='WINTER-SHOW')) maps.push({name:key+'　'+t.title,layout,songId:t.id});
        }
      }
    }
    for (const layout of layouts) if (!maps.some(m=>m.layout===layout)) maps.push({name:layout.name,layout});
    const matches=m=>only==='song:'+m.songId || only==='layout:'+m.layout?.id;
    if (only && !maps.some(matches)) throw Error('配置図が変更されました。本番を開き直してください。');
    if (maps.length) {
      const all=choice(choices,'配置図');
      const list=el('details'),summary=el('summary');
      list.append(summary);options.append(list);
      let chosen=false;
      const checks=maps.map(m=>{
        const {name,layout}=m;
        const check=choice(list,name);
        if (only && !chosen && matches(m)) { check.checked=true; chosen=true; }
        const map=sheet('配置図　'+name,check);
        if (window.WinterSample && id==='WINTER-SHOW') {
          map.classList.add('tp-map');
          map.append(window.WinterSample.fixedBoard(layout));
          map.append(el('small',layout?.items.some(i=>i.kind==='person')?'— は担当者が未設定の楽器です。':'担当未設定のため楽器の位置のみ表示しています。'));
        } else {
          BandShared.renderLayout(map,layout);
          map.querySelector('.layout-controls')?.remove();
        }
        return check;
      });
      all.onchange=()=>checks.forEach(c=>{c.checked=all.checked;});
      function countMaps() {
        const count=checks.filter(c=>c.checked).length;
        all.checked=count===checks.length;
        all.indeterminate=count>0 && count<checks.length;
        summary.textContent='配置図を曲ごとに選ぶ（'+count+' / '+checks.length+'）';
      }
      options.addEventListener('change',countMaps);countMaps();
      const clear=button('すべて解除',()=>{
        options.querySelectorAll('input').forEach(c=>{c.checked=false;});
        list.open=true;
        countMaps();update();
      },undefined,'tp-clear');
      options.append(clear);
    }
    options.append(status);
    function update() {
      for (const {page,check} of sheets) page.hidden=!check.checked;
      print.disabled=!sheets.some(s=>s.check.checked);
      status.textContent=print.disabled?'印刷する項目を選んでください。':'下のプレビューを確認して「印刷・PDF保存」を押します。';
    }
    options.addEventListener('change',update);update();
    document.addEventListener('keydown',escape);
    document.body.append(root);document.body.classList.add('teacher-printing');
    back.focus({preventScroll:true});window.scrollTo(0,0);
  }
  function concerts(wrap) {
    const data=state.data.performances;
    const shows=state.data.sessions.filter(eventFor).sort((a,b)=>b['日付'].localeCompare(a['日付']));
    if (!shows.length) wrap.append(el('p','公開済みの本番はありません。','muted'));
    for (const s of shows) {
      const event=eventFor(s), id=s['予定ID'];
      const card=el('article',undefined,'card teacher-info');
      card.id=id+'-concert';
      wrap.append(card);
      card.append(el('small',s['日付']+'　'+(event['会場']||'会場未定')),el('h2',event['本番名']||'本番'));
      if (s['実施有無_am']==='なし') { card.append(el('p','中止','warning')); continue; }
      card.append(el('p','集合 '+(s['集合']||'未定')+'　開演 '+(s['開始']||'未定')+'　解散 '+(s['解散']||'未定')));
      const stage=data.stageItems.filter(t=>t.sessionId===id).sort(BandShared.stageOrder);
      const layouts=data.layouts.filter(l=>l.sessionId===id).map(teacherLayout);
      card.append(SantaLines.roster(id));
      const print=button('流れ・MC・配置図を印刷',()=>openPrint(id,print),undefined,'primary tp-open');
      card.append(print);
      function fold(title) {
        const box=el('details',undefined,'teacher-fold');
        box.append(el('summary',title)); card.append(box); return box;
      }
      const day=fold('当日の流れ');
      BandShared.renderDaySchedule(day,s,data.daySchedule,data.places);
      const flow=fold('曲順・MC台本');
      if (!stage.length) flow.append(el('p','曲順は未登録です。'));
      let song=0, mc=0;
      for (const item of stage) {
        const line=el('div',undefined,'teacher-cue');
        line.append(el('strong',item.kind==='曲'? ++song+'曲目':item.kind==='MC'?'MC '+(++mc):item.kind));
        if (item.stage.speakerNames.length) line.append(el('small','　'+item.stage.speakerNames.join('・')));
        line.append(el('p',item.title));
        if(SantaLines.active(item))SantaLines.render(line.lastChild,item.title);
        if (item.stage.changes) line.append(el('small',item.stage.changes,'muted'));
        flow.append(line);
      }
      const maps=fold('曲ごとの配置図');
      if (!layouts.length) maps.append(el('p','配置図は未登録です。'));
      else if (window.WinterSample && id==='WINTER-SHOW') {
        const board=window.WinterSample.songBoard(stage.filter(t=>t.day!=='前日'),layouts,'',null,
          (song,trigger)=>openPrint(id,trigger,'song:'+song.id));
        maps.append(board);
      } else layouts.forEach(layout=>{
        BandShared.renderLayout(maps,layout);
        const one=button('この配置図だけ印刷',()=>openPrint(id,one,'layout:'+layout.id),undefined,'tp-single');
        maps.append(one);
      });
    }
  }
  function render() {
    switchMenu();
    renderMonths(); const wrap = $('sessions'); wrap.replaceChildren();
    const sessions = monthSessions();
    if (view===2) { concerts(wrap); updateSaveState(); return; }
    if (!sessions.length) { wrap.append(el('p', 'この月の候補日はありません。', 'muted')); updateSaveState(); return; }
    if (view===1) { schedule(wrap,sessions); updateSaveState(); return; }
    const upcoming=sessions.filter(s=>!past(s)),history=sessions.filter(past);
    function grid(days) {
      const card=el('section',undefined,'card teacher-grid-card');
      const table=el('table',undefined,'teacher-grid');
      const head=table.createTHead().insertRow();
      for (const label of ['日付','午前','午後']) head.append(el('th',label));
      const body=table.createTBody();
      days.forEach(s=>body.append(renderSession(s)));
      card.append(table);return card;
    }
    wrap.append(el('p','','answer-summary'));
    if (upcoming.length) wrap.append(grid(upcoming));
    if (history.length) {
      const details=el('details',undefined,'teacher-history');
      const key=state.monthId;
      details.open=openedMonths.has(key);
      details.ontoggle=()=>{if(details.isConnected) details.open?openedMonths.add(key):openedMonths.delete(key);};
      details.append(el('summary','過去の予定（'+history.length+'日）・回答を確認／変更'),grid(history));
      wrap.append(details);
    }
    updateSaveState();
  }
  function draftSummary() {
    const changed=state.data.sessions.filter(s=>['am','pm'].some(k=>currentValue(s['予定ID'],k)!==undefined));
    const dates=new Set(changed.map(s=>s['日付']));
    const years=new Set([...dates].map(d=>d.slice(0,4)));
    const counts=new Map();
    for (const s of changed) {
      const [year,month,day]=s['日付'].split('-');
      const label=(years.size>1?year+'年':'')+Number(month)+'月'+(dates.size===1?Number(day)+'日':'');
      const changedSlots=['am','pm'].filter(k=>currentValue(s['予定ID'],k)!==undefined);
      counts.set(label,(counts.get(label)||0)+changedSlots.length);
    }
    return [...counts].map(([label,n])=>label+'の'+n+'枠').join('・');
  }
  function updateSaveState() {
    const count=state.draft.size;
    const days=monthSessions().filter(s=>!past(s) && slots(s).length);
    const pending=days.filter(s=>slots(s).some(k=>!answer(s,k)));
    const missing=pending.reduce((n,s)=>n+slots(s).filter(k=>!answer(s,k)).length,0);
    const summary=document.querySelector('.answer-summary');
    if (summary) {
      summary.textContent=!days.length?'この月は今日以降に回答する練習はありません。':
        !missing?'今日以降の練習はすべて入力済みです。':
        '今日以降の未回答 '+missing+'枠　次は'+pending[0]['日付'].slice(5).replace('-','/')+' '+slots(pending[0]).filter(k=>!answer(pending[0],k)).map(apiSlot).join('・');
    }
    $('save-state').textContent=state.busy?'処理中…':count?'未保存　'+draftSummary():
      receipt || (missing?'今日以降 未回答 '+missing+'枠':days.length?'回答済み':'今後の回答なし');
    $('save-state').classList.toggle('saved-ok',Boolean(receipt&&!state.busy&&!count));
    $('save').textContent=count?'変更を保存':'回答を保存';
    $('workspace').classList.toggle('teacher-dirty',count>0);
    $('pending-answers').hidden=!view || !count;
    $('pending-answers').textContent='未保存の回答 '+count+'枠・参加可否に戻る';
    $('save').disabled = state.busy || !count;
    $('workspace').disabled = state.busy;
  }
  async function load() {
    state.data = await api.request('teacher_bootstrap');
    state.draft.clear();
    if (!state.monthId) {
      const answerable=months().filter(m=>state.data.sessions.some(s=>s['月ID']===m['月ID'] && ['am','pm'].some(k=>needsTeacherInput(s,k))));
      const future=answerable.filter(m=>state.data.sessions.some(s=>s['月ID']===m['月ID'] && !past(s) && slots(s).length));
      state.monthId=preferredMonth(future.length?future:months());
    }
    state.monthId = preferredMonth(months()); $('teacher-name').textContent = state.data.teacher?.['氏名'] || '先生'; $('connection').hidden = true; $('workspace').hidden = false; render();
  }
  async function run(task, success) {
    if (state.busy) return; state.busy = true; updateSaveState(); message('処理中です…');
    try { await task(); message(success || ''); } catch (error) { if (error.code === 'unauthorized' || error.code === 'forbidden') api.forget(); message(error.message || '接続に失敗しました。', true); } finally { state.busy = false; updateSaveState(); }
  }
  $('save').addEventListener('click', () => run(async () => { const saved=draftSummary(); const records = [...state.draft.entries()].map(([key, availability]) => { const [sessionId, slot] = key.split('|'); return { sessionId, slot: apiSlot(slot), availability }; }); await api.request('save_teacher_availability', { records }); await load(); receipt='✓ '+saved+'を保存しました'; }, ''));
  $('connect').addEventListener('click', () => run(async () => { api.configure($('api-url').value.trim()); await load(); }, '接続しました。'));
  window.addEventListener('beforeunload', event => {
    if (state.draft.size) { event.preventDefault(); event.returnValue = ''; }
  });
  if (!api.hasToken) message('先生用の招待URL（teacher.html?t=…）から開いてください。', true);
  else if (!api.endpoint) { $('connection').hidden = false; message('初回の接続先を設定してください。'); }
  else run(load, '');
  if (window.WinterSample) window.WinterSample.targetMonth=index=>{selectedMonths[index-1]=state.monthId;};
  if (window.WinterSample) window.WinterSample.homeData=()=>({
    monthId:state.monthId, data:state.data, sessions:monthSessions(),
    missing:s=>slots(s).filter(k=>!answer(s,k)).map(apiSlot)
  });
})();
