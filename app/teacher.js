'use strict';
(() => {
  const api = BandAPI.create('t');
  const $ = id => document.getElementById(id);
  const state = { data: undefined, monthId: '', draft: new Map(), busy: false, editing:false };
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
    const date = sessionDate(session); const day = ['日', '月', '火', '水', '木', '金', '土'][date.getDay()];
    const dateCell = el('th', undefined, 'teacher-day-date'); dateCell.scope = 'row';
    dateCell.append(el('span', `${session['日付'].slice(5).replace('-', '/')}（${day}）`));
    const times = session['開始'] && session['終了'] ? `${session['開始']}–${session['終了']}` : '';
    if (session['種別'] === '通常練習') {
      const placeName = id => (state.data.places || []).find(item => item['場所ID'] === id)?.['名称'] || '未設定';
      dateCell.append(el('small', placeName(session['場所ID']), 'teacher-practice-place'));
      if (session['集合場所ID']) dateCell.append(el('small', '集合 ' + placeName(session['集合場所ID'])));
      if (times) dateCell.append(el('small', times));
    } else {
      const place = session['場所名'] || (state.data.places || []).find(item => item['場所ID'] === session['場所ID'])?.['名称'] || '';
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
  function render() {
    renderMonths(); const wrap = $('sessions'); wrap.replaceChildren();
    const sessions = monthSessions();
    if (!sessions.length) { wrap.append(el('p', 'この月の候補日はありません。', 'muted')); updateSaveState(); return; }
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
    const now = new Date();
    now.setHours(0,0,0,0);
    const past = sessions.filter(s => sessionDate(s) < now);
    const upcoming = sessions.filter(s => sessionDate(s) >= now);
    upcoming.forEach(s => body.append(renderSession(s)));
    if (past.length && upcoming.length) {
      const divider = el('tr'), title = el('th','過去の予定','muted');
      title.colSpan = 3; divider.append(title); body.append(divider);
    }
    past.forEach(s => body.append(renderSession(s)));
    table.append(head, body);
    const toggle = button(state.editing ? '閲覧に戻る' : '参加可否を編集', () => {
      state.editing = !state.editing; render();
    }, state.editing, 'teacher-edit');
    if (!state.editing) table.querySelectorAll('button').forEach(b => b.disabled = true);
    card.append(toggle,table); wrap.append(card);
    (state.data.publishedSessions||[]).filter(s=>s['種別']==='本番'&&monthKey(s['月ID'])===monthKey(state.monthId)).forEach(s=>{const section=el('section',undefined,'card');const event=(state.data.publishedEvents||[]).find(e=>e['予定ID']===s['予定ID']);section.append(el('h2',event?.['本番名']||'公開済みの本番'));BandShared.renderDaySchedule(section,s,state.data.daySchedule||[],state.data.places||[]);for(const item of (state.data.stageItems||[]).filter(i=>i.sessionId===s['予定ID'])){const detail=el('details');detail.append(el('summary',`${item.order}. ${item.kind} · ${item.title}`),el('p',(item.stage?.speakerNames||[]).join('・')||'担当未指定'),el('p',item.stage?.changes||''));section.append(detail);}for(const layout of (state.data.layouts||[]).filter(l=>l.sessionId===s['予定ID'])){const detail=el('details');detail.append(el('summary',layout.name));BandShared.renderLayout(detail,layout);section.append(detail);}wrap.append(section);});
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
    $('save').disabled = state.busy || !count;
    $('workspace').disabled = state.busy;
  }
  async function load() {
    state.data = await api.request('teacher_bootstrap');
    state.draft.clear(); state.monthId = preferredMonth(months()); $('teacher-name').textContent = state.data.teacher?.['氏名'] || '先生'; $('connection').hidden = true; $('workspace').hidden = false; render();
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
