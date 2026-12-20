'use strict';
(() => {
  const api = BandAPI.create('t');
  const $ = id => document.getElementById(id);
  const state = { data: undefined, monthId: '', draft: new Map(), busy: false };
  const apiSlot = slot => ({ am: '午前', pm: '午後', 終日: '終日' }[slot] || slot);
  const sessionDate = session => new Date(`${session['日付']}T00:00:00+09:00`);
  const monthKey = value => String(value || '').trim().slice(0, 7);
  function preferredMonth(list) {
    const keys = list.map(m => monthKey(m['月ID'])).sort();
    const today = new Date();
    const current = today.getFullYear() + '-' + String(today.getMonth()+1).padStart(2,'0');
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
    message(''); updateSaveState(); }
  function renderMonths() {
    const wrap = $('months'); wrap.replaceChildren();
    for (const month of months()) wrap.append(button(monthLabel(month['月ID']), () => { state.monthId = monthKey(month['月ID']); render(); }, monthKey(state.monthId) === monthKey(month['月ID'])));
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
    const status = el('small', value ? '' : '未回答','answer-status');
    cell.append(status);
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', `${session['日付']} ${label}の可否`);
    for (const [id, symbol, accessibleName] of [['○', '○', '参加可'], ['×', '×', '不可']]) {
      const node = button(symbol, () => {
        if (state.busy) return;
        value = value === id ? '' : id;
        status.textContent = value ? '' : '未回答';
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
  function schedule(wrap,sessions) {
    for (const s of sessions) {
      const event=eventFor(s);
      const place=id=>state.data.places.find(p=>p['場所ID']===id)?.['名称'] || '未定';
      const live=s['確定状態']==='公開';
      const card=el('article',undefined,'card teacher-info');
      const cancelled=!isPracticeSlot(s,'am') && !isPracticeSlot(s,'pm') || s['種別']==='本番' && s['実施有無_am']==='なし';
      card.append(el('span',cancelled?'中止・休み':live?'公開済み':'候補（未確定）',cancelled || !live?'teacher-status tentative':'teacher-status'),
        el('h2',s['日付']+'　'+(event?.['本番名'] || s['種別'])));
      if (!cancelled) {
        card.append(el('p',(s['開始']||'未定')+' 〜 '+(s['終了']||'未定')+'　'+(event?event['会場']||'会場未定':place(s['場所ID']))));
        if (s['集合'] || s['解散']) card.append(el('p','集合 '+(s['集合']||'未定')+'　解散 '+(s['解散']||'未定')));
        const meet=event?s['場所ID']:s['集合場所ID'];
        if (meet) card.append(el('p','集合場所　'+place(meet)));
        if (event) card.append(button('本番の流れ・配置図を見る',()=>{
          selectView(2); $(s['予定ID']+'-concert')?.scrollIntoView();
        }));
      }
      wrap.append(card);
    }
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
      const layouts=data.layouts.filter(l=>l.sessionId===id);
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
        if (item.stage.changes) line.append(el('small',item.stage.changes,'muted'));
        flow.append(line);
      }
      const maps=fold('曲ごとの配置図');
      if (!layouts.length) maps.append(el('p','配置図は未登録です。'));
      else if (window.WinterSample && id==='WINTER-SHOW') maps.append(window.WinterSample.songBoard(stage,layouts));
      else layouts.forEach(layout=>BandShared.renderLayout(maps,layout));
    }
  }
  function render() {
    switchMenu();
    renderMonths(); const wrap = $('sessions'); wrap.replaceChildren();
    const sessions = monthSessions();
    if (view===2) { concerts(wrap); updateSaveState(); return; }
    if (!sessions.length) { wrap.append(el('p', 'この月の候補日はありません。', 'muted')); updateSaveState(); return; }
    if (view===1) { schedule(wrap,sessions); updateSaveState(); return; }
    if (!sessions.some(s=>needsTeacherInput(s,'am') || needsTeacherInput(s,'pm'))) {
      wrap.append(el('p','この月に参加可否を回答する練習はありません。','muted'));
    }
    const card = el('section', undefined, 'card teacher-grid-card');
    const table = el('table', undefined, 'teacher-grid');
    const head = el('thead'); const heading = el('tr');
    const columns = [['日付', ''], ['午前', ''], ['午後', '']];
    for (const [label, time] of columns) {
      const th = el('th');
      th.append(el('span', label));
      if (time) th.append(el('small', time));
      heading.append(th);
    }
    head.append(heading);
    const body = el('tbody');
    const now = sessionDate({'日付':new Date(Date.now()+9*3600000).toISOString().slice(0,10)});
    const past = sessions.filter(s => sessionDate(s) < now);
    const upcoming = sessions.filter(s => sessionDate(s) >= now);
    upcoming.forEach(s => body.append(renderSession(s)));
    if (past.length) {
      const divider = el('tr'), title = el('th','過去の予定','muted');
      title.colSpan = 3; divider.append(title); body.append(divider);
    }
    past.forEach(s => body.append(renderSession(s)));
    table.append(head, body); card.append(table); wrap.append(card);
    updateSaveState();
  }
  function updateSaveState() {
    const count = state.draft.size;
    let total = 0, answered = 0;
    for (const s of monthSessions()) for (const slot of ['am','pm']) {
      if (!needsTeacherInput(s,slot)) continue;
      total++;
      if (currentValue(s['予定ID'],slot) ?? existingValue(s['予定ID'],slot)) answered++;
    }
    $('save-state').textContent = (total ? '選択 ' + answered + '/' + total + '枠' : '回答不要') +
      (state.busy ? '　処理中…' : count ? '　全月で未保存 ' + count + '枠' : $('message').textContent === '回答を保存しました。' ? '　保存済み' : '');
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
      state.monthId=preferredMonth(answerable);
    }
    state.monthId = preferredMonth(months()); $('teacher-name').textContent = state.data.teacher?.['氏名'] || '先生'; $('connection').hidden = true; $('workspace').hidden = false; render();
  }
  async function run(task, success) {
    if (state.busy) return; state.busy = true; updateSaveState(); message('処理中です…');
    try { await task(); message(success || ''); } catch (error) { if (error.code === 'unauthorized' || error.code === 'forbidden') api.forget(); message(error.message || '接続に失敗しました。', true); } finally { state.busy = false; updateSaveState(); }
  }
  $('save').addEventListener('click', () => run(async () => { const records = [...state.draft.entries()].map(([key, availability]) => { const [sessionId, slot] = key.split('|'); return { sessionId, slot: apiSlot(slot), availability }; }); await api.request('save_teacher_availability', { records }); await load(); }, '回答を保存しました。'));
  $('connect').addEventListener('click', () => run(async () => { api.configure($('api-url').value.trim()); await load(); }, '接続しました。'));
  window.addEventListener('beforeunload', event => {
    if (state.draft.size) { event.preventDefault(); event.returnValue = ''; }
  });
  if (!api.hasToken) message('先生用の招待URL（teacher.html?t=…）から開いてください。', true);
  else if (!api.endpoint) { $('connection').hidden = false; message('初回の接続先を設定してください。'); }
  else run(load, '');
})();
