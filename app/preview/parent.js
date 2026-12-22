'use strict';
(() => {
  const api = BandAPI.create('k');
  const $ = id => document.getElementById(id);
  const state = { data: undefined, monthId: window.WinterSample?.demoMonth || '', guardianId: '', tab: window.WinterSample && !window.WinterSample.ownFamily && window.WinterSample.view!=='answer'?'card':'input', guideTab: 'duty', attendance: new Map(), offers: new Map(), busy: false, savedDrafts: false, saveFeedback: { kind: 'idle', text: '' }, cards: undefined, cardLoading: false, cardPerson: window.WinterSample?.person||'', cardSession: '', openSessions: new Set() };
  if(window.WinterSample) window.WinterSample.isGuardian=id=>state.cards?.guardians?.some(g=>g['保護者ID']===id);
  const tabs = [['input', '出欠・当番回答'], ['share', '予定を見る'], ['guide', '当番・本番ガイド'], ['card', '個人カード']];
  const attendanceKey = (memberId, sessionId) => `${memberId}|${sessionId}`;
  const offerKey = (guardianId, sessionId) => `${guardianId}|${sessionId}`;
  const monthKey = value => String(value || '').trim().slice(0, 7);
  function preferredMonth(list) {
    const keys = list.map(m => monthKey(m['月ID'])).sort();
    const today = new Date();
    const current = today.getFullYear() + '-' + String(today.getMonth()+1).padStart(2,'0');
    return keys.includes(state.monthId) ? state.monthId : keys.find(key => key >= current) || keys.at(-1) || '';
  }
  const monthLabel = value => monthKey(value).replace(/-0?/, '年') + '月';
  const bool = value => value === true || value === 'true' || value === 1 || value === '1' || value === '○';
  const inputSessions = () => (state.data?.inputSessions || []).filter(s => monthKey(s['月ID']) === state.monthId).sort((a, b) => a['日付'].localeCompare(b['日付']));
  const answer = value => value === undefined || value === '' || value === null ? undefined : bool(value);
  const members = () => state.data?.members || [];
  const guardians = () => state.data?.guardians || [];
  function el(tag, text, className) { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (className) node.className = className; return node; }
  function button(label, click, selected, className) { const node = el('button', label, className); node.type = 'button'; node.disabled = state.busy; node.addEventListener('click', click); if (selected !== undefined) node.setAttribute('aria-pressed', String(selected)); return node; }
  function pills(options, value, change, label) { const wrap = el('div', undefined, 'pills'); wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', label); options.forEach(([id, name]) => wrap.append(button(name, () => change(id), value === id))); return wrap; }
  function message(text, error = false) { $('message').textContent = text; $('message').className = error ? 'error' : ''; $('message').setAttribute('role', error ? 'alert' : 'status'); }
  const saveFeedbackNode = el('p', '', 'parent-save-feedback');
  saveFeedbackNode.id = 'parent-save-feedback';
  function setSaveFeedback(kind, text) {
    state.saveFeedback = { kind, text };
    saveFeedbackNode.className = `parent-save-feedback ${kind === 'error' ? 'error' : kind === 'saved' ? 'success' : 'muted'}`;
    saveFeedbackNode.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    saveFeedbackNode.setAttribute('aria-live', kind === 'error' ? 'assertive' : 'polite');
    saveFeedbackNode.setAttribute('aria-atomic', 'true');
    if (saveFeedbackNode.textContent !== text) saveFeedbackNode.textContent = text;
  }
  function hasUnsavedAnswers() { return !state.savedDrafts && Boolean(state.attendance.size || state.offers.size); }
  function markUnsaved() { state.savedDrafts = false; setSaveFeedback('dirty', '未保存（全月分）'); if ($('save-answers')) $('save-answers').disabled = false; }
  function isAllDayRest(session) { return session['実施有無_am'] === 'なし' && (session['種別'] === '本番' || session['実施有無_pm'] === 'なし'); }
  function slotList(session) { return session['種別'] === '本番' ? [['am', '終日']] : [['am', '午前'], ['pm', '午後']]; }
  function isOpen(session, slot) { return session['種別'] === '本番' ? slot === 'am' && session['実施有無_am'] !== 'なし' : session[`実施有無_${slot}`] !== 'なし'; }
  function existingAttendance(memberId, sessionId) {
    const row = (state.data.attendance || []).find(item => item['子どもID'] === memberId && item['予定ID'] === sessionId);
    return row ? { morning: answer(row['午前']), afternoon: answer(row['午後']), '連絡事項': row['連絡事項'] || '' } : {};
  }
  function attendanceValue(memberId, sessionId) { return state.attendance.get(attendanceKey(memberId, sessionId)) || existingAttendance(memberId, sessionId); }
  function offerValue(guardianId, sessionId, includeDraft = true) {
    const draft = includeDraft && state.offers.get(offerKey(guardianId, sessionId)); if (draft) return draft;
    const row = (state.data.dutyOffers || []).find(item => item['保護者ID'] === guardianId && item['予定ID'] === sessionId);
    return row ? { available: answer(row['可否']), morning: answer(row['午前可否']), afternoon: answer(row['午後可否']), 'メモ': row['メモ'] || '' } : {};
  }
  function markAttendance(memberId, sessionId, patch) { if (state.busy) return; state.attendance.set(attendanceKey(memberId, sessionId), { ...attendanceValue(memberId, sessionId), ...patch }); markUnsaved(); }
  function markOffer(guardianId, sessionId, patch) { if (state.busy) return; state.offers.set(offerKey(guardianId, sessionId), { ...offerValue(guardianId, sessionId), ...patch }); markUnsaved(); }
  function inputMonths() { return (state.data?.months || []).filter(m => (state.data?.inputSessions || []).some(s => monthKey(s['月ID']) === monthKey(m['月ID']))).sort((a, b) => monthKey(a['月ID']).localeCompare(monthKey(b['月ID']))); }
  function dateLabel(value) { const date = new Date(`${value}T00:00:00+09:00`); return `${date.getMonth() + 1}月${date.getDate()}日（${['日','月','火','水','木','金','土'][date.getDay()]}）`; }
  function placeName(session, key = '場所ID', fallback = '場所未設定') { return (state.data.places || []).find(place => place['場所ID'] === session[key])?.['名称'] || fallback; }
  function completeAttendance(memberId, session) { const row = attendanceValue(memberId, session['予定ID']); return slotList(session).filter(([slot]) => isOpen(session, slot)).every(([slot]) => typeof row[slot === 'am' ? 'morning' : 'afternoon'] === 'boolean'); }
  function dutySlots(s) {
    if (isAllDayRest(s)) return [];
    return [['morning','午前'],['afternoon','午後']].filter(([key]) =>
      s['種別'] === '本番' || isOpen(s,key === 'morning' ? 'am' : 'pm'));
  }
  function hasEnded(s) {
    const now=new Date(Date.now()+32400000).toISOString();
    const today=now.slice(0,10);
    return s.日付<today || (s.日付===today && /^\d{2}:\d{2}$/.test(s.解散) && now.slice(11,16)>=s.解散);
  }
  function dutyRespondents(s) {
    return guardians().slice(0, s['種別'] === '本番' ? 2 : 1);
  }
  function missingDuty(s, includeDraft = true) {
    const offers = dutyRespondents(s).map(g => offerValue(g['保護者ID'], s['予定ID'], includeDraft));
    if (!offers.length) return [];
    return dutySlots(s).filter(([key]) => !offers.some(o => typeof o[key] === 'boolean')).map(([,label]) => label);
  }
  window.WinterSample.badgeCount=()=>inputSessions().filter(s=>{
    if (isAllDayRest(s)||hasEnded(s)) return false;
    return missingDuty(s, false).length > 0 ||
      members().some(m=>childSlots(s).some(([key])=>existingAttendance(m['子どもID'],s['予定ID'])[key]===undefined));
  }).length;
  function progress(s) {
    const answered = members().filter(m => completeAttendance(m['子どもID'],s)).length;
    const missing = missingDuty(s);
    return {answered, missing, complete:answered === members().length && !missing.length};
  }
  function monthPicker() {
    const keys = inputMonths().map(m => monthKey(m['月ID']));
    if (!keys.length) return document.createDocumentFragment();
    const current = keys.indexOf(state.monthId);
    const bar = el('nav', undefined, 'parent-month');
    bar.setAttribute('aria-label', '対象月');
    function change(id) {
      showPast = false; state.monthId = id;
      state.openSessions.clear();
      render();
      document.querySelector('.parent-month select')?.focus({preventScroll:true});
    }
    function adjacent(step) {
      const id = keys[current + step];
      if (!id) return el('span');
      const short = Number(id.slice(5)) + '月';
      const link = button(step < 0 ? '‹ ' + short : short + ' ›', () => change(id));
      link.setAttribute('aria-label', monthLabel(id) + 'を表示');
      return link;
    }
    const picker = el('select');
    picker.setAttribute('aria-label', '表示する月');
    picker.disabled = state.busy;
    for (const id of keys) {
      const option = el('option', monthLabel(id));
      option.value = id;
      picker.append(option);
    }
    picker.value = state.monthId;
    picker.addEventListener('change', () => change(picker.value));
    bar.append(adjacent(-1), keys.length > 1 ? picker : el('strong', monthLabel(state.monthId)), adjacent(1));
    return bar;
  }
  let showPast = false;
  let answerDay = new URLSearchParams(location.search).get('day');
  function familyMenu() {
    const nav = $('tabs');
    nav.classList.add('winter-family');
    const links = [['input','📝','出欠回答','出欠・当番'],['share','📅','予定確認','練習日・時間'],['card','🎺','本番','出番・MC・印刷']];
    nav.replaceChildren(...links.map(([id,icon,title,hint]) => {
      const item = button('', () => switchTab(id), state.tab === id);
      const symbol = el('span',icon);
      symbol.setAttribute('aria-hidden','true');
      item.append(symbol, el('strong',title), el('small',hint));
      return item;
    }));
    $('extras').replaceChildren(button('当番・本番ガイド',()=>switchTab('guide'),state.tab==='guide'));
    document.querySelector('header h1').textContent = state.tab === 'guide' ? '当番・本番ガイド' :
      state.tab === 'card' ? '本番の個人カード' : links.find(t=>t[0]===state.tab)[2];
  }
  function renderWinterCard(panel, data, sessions, people, event) {
    const person = state.cardPerson;
    const session = sessions.find(s => s['予定ID'] === state.cardSession);
    const member = data.members.find(m => m['子どもID'] === person);
    const name = member?.['氏名'] || data.guardians.find(g=>g['保護者ID']===person)?.['表示名'] || '選択中の人';
    const stage = data.stageItems.filter(t=>t.sessionId===state.cardSession).sort(BandShared.stageOrder);
    const assigned = data.timelineItems.filter(t=>t['予定ID']===state.cardSession && t.scope!=='ステージ進行' && String(t['担当']).split(',').includes(person)).sort(BandShared.compareTimeline);
    const songs = stage.filter(t=>t.kind==='曲' && t.instruments[person]?.length);
    const spoken = stage.filter(t=>t.kind==='MC' && t.roles[person]?.includes('話す担当'));
    const box = el('section',undefined,'family-overview');
    const title = s => (data.events.find(e=>e['予定ID']===s['予定ID'])?.['本番名'] || '本番名未設定');
    if (sessions.length>1) {
      const picker=el('select');
      picker.setAttribute('aria-label','本番を選ぶ');
      sessions.forEach(s=>picker.add(new Option(s['日付']+'　'+title(s),s['予定ID'])));
      picker.value=state.cardSession;
      picker.onchange=()=>{state.cardSession=picker.value;render();};
      box.append(picker);
    }
    box.append(el('small',session['日付']+'　'+(event['会場']||'会場未定')),el('h2',title(session)));
    const times = el('div',undefined,'family-times');
    for (const [key,label] of [['集合','集合'],['開始','本番開始'],['解散','解散']]) {
      const time=el('div',label);
      time.append(el('strong',session[key]||'未定')); times.append(time);
    }
    const place=data.places.find(p=>p['場所ID']===session['場所ID']);
    box.append(times,el('p','集合場所　'+(place?.['名称']||'未定')));
    if (isAllDayRest(session)) box.append(el('strong','この本番は中止です。','warning'));
    function fold(parent,label,detail='') {
      const part = el('details',undefined,'family-fold');
      const heading = el('summary',label);
      if (detail) heading.append(el('small',detail));
      part.append(heading); parent.append(part);
      return part;
    }
    const stuff=fold(box,'服装・持ち物・連絡');
    for (const [key,label] of [['衣装','服装'],['子どもの持ち物','持ち物'],['全体連絡','全体連絡']])
      stuff.append(el('p',label+'　'+(event[key]||'未登録')));
    panel.append(box);
    const group=el('section',undefined,'family-person');
    group.append(el('h3','誰の出番を見る？'));
    const children = new Set(data.members.map(m=>m['子どもID']));
    for (const [child,category] of [[true,'子ども'],[false,'保護者']]) {
      const choices = [...people].filter(([id])=>children.has(id)===child)
        .map(([id,label])=>[id,label.replace(/^(子ども|保護者)：/,'')]);
      if (!choices.length) continue;
      group.append(el('strong',category,'person-category'),
        pills(choices,person,id=>{state.cardPerson=id;render();},category+'の出番'));
    }
    panel.append(group);
    if (member) {
      const print = button(name+'さんの分を印刷',()=>printMemberCard(data,session,event,member,print),undefined,'primary fp-open');
      group.append(print);
    } else if (data.members.length) group.append(el('p','お子さんの名前を選ぶと、その子の分を印刷できます。','muted'));
    const sections=el('div',undefined,'family-sections');
    panel.append(sections);
    const tasks=fold(sections,name+'さんの出番',member ? '楽器 '+songs.length+'曲・MC '+spoken.length+'件' : '担当 '+assigned.length+'件');
    for (const t of assigned) {
      const line=el('p');
      line.append(el('strong',(t['日区分']==='前日'?'前日 ':'')+(t['時刻']||'未定')+'　'),t['内容']||'未定');
      const extra=[BandShared.timelinePlace(t,data.places),t['持ち物'],t['注意点']].filter(Boolean);
      if (extra.length) line.append(el('small',extra.join('　')));
      tasks.append(line);
    }
    let mc=0;
    for (const t of stage) {
      if(t.kind==='MC') mc++;
      const roles=t.roles[person]||[];
      if(!roles.length) continue;
      const line=el('p');
      line.append(el('strong',t.kind==='MC'?'MC '+mc:t.title),el('small',roles.join('・')));
      for(const h of t.handoffs[person]||[]) line.append(el('small',h.out?h.label+'を'+h.other+'に渡す':h.other+'から'+h.label+'を受け取る'));
      tasks.append(line);
    }
    if(tasks.childElementCount===1) tasks.append(el('p','担当はまだ登録されていません。'));
    const sample=el('div');
    const script = spoken.length ? fold(sections,name+'さんのMC台本',spoken.length+'件') : null;
    winterCueCard(script,data,name+'さん',sample);
    const maps=fold(sections,'楽器・配置図','全'+stage.filter(t=>t.kind==='曲').length+'曲');
    maps.append(window.WinterSample.songBoard(stage,data.layouts,person));
    maps.open=window.WinterSample.view==='layout';
    const flow=fold(sections,'当日の流れ',dateLabel(session['日付']));
    BandShared.renderDaySchedule(flow,session,data.daySchedule||[],data.places||[]);
    const progress=fold(sections,'演奏の流れ','曲順・MC');
    let index=0;
    BandShared.renderProgress(progress,stage.map(t=>t.kind==='MC'?{...t,title:(++index)+'　'+(window.WinterSample.mcLines.find(c=>c.text===t.title)?.label || t.title.split('\n')[0])}:t),data.layouts.filter(l=>l.sessionId===state.cardSession),person,'parent-'+state.cardSession);
    panel.append(button('最新の本番情報を読み込む',()=>{state.cards=undefined;render();},undefined,'text-link'));
    if (window.WinterSample.ownFamily) return;
    const demo=fold(panel,'別の家庭の見本を試す');
    demo.append(sample);
  }
  if(window.WinterSample) window.WinterSample.selectShow=id=>{state.cardSession=id;};
  function switchTab(id) {
    if (window.WinterSample) {
      if (id==='card') state.cards=undefined;
      if (id==='share') api.request('parent_bootstrap').then(latest=>{
        if (state.tab!=='share') return;
        for(const key of ['sessions','layouts','daySchedule','events','dutyAssignments','places','attendanceCounts','teachers']) state.data[key]=latest[key];
        render();
      }).catch(()=>message('最新の予定を読み込めませんでした。再読み込みしてください。', true));
    }
    state.tab = id;
    $('more').open = false;
    render();
  }
  function render() {
    document.body.classList.toggle('own-answer',Boolean(window.WinterSample?.ownFamily && state.tab==='input'));
    if (window.WinterSample) familyMenu();
    else {
      $('tabs').replaceChildren(...tabs.slice(0,2).map(([id,label]) => button(label,()=>switchTab(id),state.tab===id)));
      $('extras').replaceChildren(...tabs.slice(2).map(([id,label]) => button(label,()=>switchTab(id),state.tab===id)));
    }
    const panel = $('panel');
    panel.replaceChildren();
    if (state.tab === 'input') return renderInput(panel);
    if (state.tab === 'share') {
      const shared = window.WinterSample ? {...state.data,layouts:state.data.layouts.filter(l=>l.sessionId!=='WINTER-SHOW')} : state.data;
      BandShared.render(panel,shared,state.monthId,true);
      const days = state.data.sessions.filter(s=>s['確定状態']==='公開' && (!state.monthId || s['月ID']===state.monthId))
        .sort((a,b)=>a['日付'].localeCompare(b['日付']));
      days.forEach((s,i)=>{
        const assigned = state.data.dutyAssignments.filter(d=>d.own && d['予定ID']===s['予定ID']);
        if (assigned.length && !isAllDayRest(s)) {
          const labels = assigned.map(d=>[d['表示名'],(d['区分']||'').split('-')[0],d['役割']].filter(Boolean).join(' '));
          panel.children[i].prepend(el('strong','ご家庭の担当　'+labels.join('、'),'my-duty'));
        }
      });
      if (window.WinterSample) days.forEach((s,i)=>{
        if (s['種別']!=='本番') return;
        const card=panel.children[i], schedule=card.querySelector('.day-schedule');
        const open=button(s['予定ID']==='WINTER-SHOW'?'出番・MC・印刷を見る':'個人カードを見る',()=>{state.cardSession=s['予定ID'];switchTab('card');},undefined,'primary');
        if(schedule) {
          const fold=el('details',undefined,'family-fold');
          fold.append(el('summary','当日の流れを見る'));
          const times=el('p','集合 '+(s['集合']||'未定')+'　開始 '+(s['開始']||'未定')+'　解散 '+(s['解散']||'未定'),'family-time-line');
          schedule.replaceWith(times,open,fold); fold.append(schedule);
        } else card.append(open);
      });
      const cards=[...panel.children];
      days.forEach((s,i)=>{
        const card=cards[i],rest=isAllDayRest(s);
        const dirty=[...state.attendance.keys(),...state.offers.keys()].some(key=>key.endsWith('|'+s['予定ID']));
        const input=inputSessions().find(item=>item.予定ID===s.予定ID);
        const ended=hasEnded(s);
        const response=input&&!isAllDayRest(input)?progress(input):null;
        const missing=!rest&&!ended&&response&&!response.complete;
        const status=rest?'休み':ended?'終了':dirty?'未保存':!response?'公開中':missing?'未回答':'回答済';
        const hint=card.querySelector('.my-duty')?'当番あり':'';
        const fold=MonthView.fold(s,card,status,Boolean(missing),hint);
        fold.classList.add('schedule-detail');
        if (missing) {
          const label=response.answered===members().length?'当番の可否を回答する':
            response.missing.length?'出欠・当番を回答する':'出欠を回答する';
          const go=button(label+' ›',()=>{
            showPast=false;
            switchTab('input');
            const target=[...panel.querySelectorAll('.family-day')].find(n=>n.dataset.id===s.予定ID);
            if(target){
              target.tabIndex=-1;target.focus({preventScroll:true});
              target.scrollIntoView({block:'start'});
            }
          },undefined,'schedule-answer');
          fold.append(go);
        }
        panel.append(fold);
      });
      panel.prepend(monthPicker());
    } else if (state.tab === 'guide') renderGuide(panel);
    else renderCards(panel);
  }
  const childSlots = s => dutySlots(s).slice(0,s['種別']==='本番'?1:2);
  function fill(days, copy) {
    for (const s of days) {
      const sid = s['予定ID'];
      const source = copy ? attendanceValue(members()[0]['子どもID'],sid) : null;
      for (const m of members().slice(copy?1:0)) {
        const mid = m['子どもID'];
        for (const [key] of childSlots(s)) {
          const value = copy ? source[key] : true;
          if (typeof value === 'boolean' && attendanceValue(mid,sid)[key] === undefined)
            markAttendance(mid,sid,{[key]:value});
        }
      }
    }
    render();
  }
  function renderInput(panel) {
    panel.append(monthPicker());
    const dates = inputSessions();
    if (!dates.length) { panel.append(el('p','回答する予定はまだありません。')); return; }
    const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0,10);
    const past = dates.filter(s=>s['日付']<today);
    const upcoming = dates.filter(s=>s['日付']>=today);
    const required = upcoming.filter(s=>!isAllDayRest(s));
    const requested = answerDay && dates.find(s => s['日付'] === answerDay);
    if (requested && past.includes(requested)) showPast = true;
    answerDay = null;
    const context = el('div',undefined,'answer-context');
    const count = el('strong');
    count.setAttribute('aria-live','polite');
    context.append(el('span',state.data.household?.['家庭名'] || 'ご家庭'),count);
    panel.append(context);
    const bulk = button('未回答をまとめて出席',()=>{
      if (confirm('表示月の今日以降の予定で、全員の未回答の出欠を○にします。本番も含みます。回答済みの枠と当番は変わりません。')) fill(required,false);
    },undefined,'text-link');
    const tools = el('div',undefined,'answer-tools');
    tools.append(el('span','○ 出席・当番可　× 欠席・不可'), bulk);
    if (required.length) panel.append(tools);
    if (window.WinterSample && !upcoming.length) {
      panel.append(el('p','過去の回答は下の「過去の予定」で確認できます。','muted'));
      if (past.some(s=>s['種別']==='本番')) panel.append(button('本番の出番・印刷を見る',()=>switchTab('card')));
    }
    const cards = new Map();
    const nextOpen = () => required.find(s=>!progress(s).complete);
    const jump = button('未回答の日へ',()=>{
      const card = cards.get(nextOpen());
      if (card) { card.tabIndex=-1; card.focus({preventScroll:true}); card.scrollIntoView({block:'start'}); }
    });
    if (window.WinterSample && required.length>1) panel.append(jump);
    function update() {
      jump.hidden = !nextOpen();
      const done = required.filter(s=>progress(s).complete).length;
      count.textContent = required.length ? '今日以降　入力済み '+done+' / '+required.length+'日' : window.WinterSample ? 'この月は今日以降の回答対象なし' : '今日以降の回答なし';
      count.className = done===required.length?'success':'pending';
      bulk.disabled = state.busy || !required.some(s=>members().some(m=>!completeAttendance(m['子どもID'],s)));
    }
    update();
    upcoming.forEach(s=>{ const card=sessionEditor(s,update); cards.set(s,card); panel.append(card); });
    if (past.length) {
      const history = el('details',undefined,'previous-days');
      history.open = showPast;
      history.addEventListener('toggle',()=>{
        if (!history.isConnected) return;
        showPast=history.open;
        if (window.WinterSample && !upcoming.length) bar.hidden = !showPast && !hasUnsavedAnswers();
      });
      history.append(el('summary','過去の予定（'+past.length+'日）'));
      past.forEach(s=>{
        const card = sessionEditor(s,update,Boolean(window.WinterSample));
        if (s === requested) cards.set(s,card);
        history.append(card);
      });
      panel.append(history);
    }
    const bar = el('div',undefined,'save-bar parent-save-bar');
    const saveButton = button(state.busy?'保存中…':'回答を保存',save,undefined,'primary');
    saveButton.id = 'save-answers';
    saveButton.disabled = state.busy || !hasUnsavedAnswers();
    saveButton.setAttribute('aria-describedby','parent-save-feedback');
    bar.append(saveFeedbackNode,saveButton);
    bar.hidden = Boolean(window.WinterSample && !upcoming.length && !showPast && !hasUnsavedAnswers());
    panel.append(bar);
    if (requested) requestAnimationFrame(() => cards.get(requested)?.scrollIntoView({block:'center'}));
    setSaveFeedback(state.saveFeedback.kind,state.saveFeedback.text || (window.WinterSample?.ownFamily ? '途中でも保存できます' : window.WinterSample ? '回答を選ぶと途中でも保存できます' : '途中でも保存できます'));
  }
  function sessionEditor(s,update,past=false) {
    const sid = s['予定ID'], event = s['種別']==='本番';
    const day = dateLabel(s['日付']);
    const info = event && state.data.events.find(e=>e['予定ID']===sid);
    const card = el('article',undefined,'card family-day');
    card.dataset.id=sid;
    const title = el('div',undefined,'day-heading');
    const status = el('strong');
    title.append(el('h2',day),el('span',s['種別'],'badge'),status);
    card.append(title);
    if (event) card.append(el('strong',info?.['本番名'] || '本番名未設定'));
    if (isAllDayRest(s)) { card.append(el('p','お休み・回答不要')); return card; }
    const meeting = event?'場所ID':'集合場所ID';
    const hours = s['開始'] || s['終了'] ? (s['開始']||'未定')+'–'+(s['終了']||'未定') : '時刻未定';
    card.append(el('div',hours+'　'+(event?info?.['会場']||'会場未定':placeName(s)),'where'),
      el('div','集合 '+(s['集合']||'未定')+'　解散 '+(s['解散']||'未定')+(s[meeting]?'　集合場所 '+placeName(s,meeting):''),'when'));
    PracticeMusic.dayLink(card,s);
    const slots = dutySlots(s);
    const table = el('table',undefined,'responses');
    table.setAttribute('aria-label',day+'の出欠と当番');
    const header = table.createTHead().insertRow();
    header.append(el('th',window.WinterSample?'子どもの出欠':'出欠'));
    if (event) {
      const full = el('th','終日');
      full.colSpan = 2;
      header.append(full);
    }
    for (const [key,label] of event ? [] : slots) {
      const th = el('th',label);
      if (slots.length===2) {
        const defaults = BandPracticePlan.defaults('all');
        if (s['開始']===defaults['開始'] && s['終了']===defaults['終了']) {
          const t = BandPracticePlan.defaults(key==='morning'?'am':'pm');
          th.append(el('small',t['開始']+'–'+t['終了']));
        }
      }
      header.append(th);
    }
    const body = table.createTBody();
    const copy = members().length>1 ? button('兄弟の未回答に反映',()=>fill([s],true),undefined,'text-link') : null;
    function refresh() {
      const done = progress(s).complete;
      status.textContent = done?'✓ 入力済み':past?'過去の未回答':'未回答あり';
      status.className = done?'success':past?'muted':'pending';
      if (copy) copy.disabled = state.busy || !childSlots(s).some(([k])=>
        typeof attendanceValue(members()[0]['子どもID'],sid)[k]==='boolean' &&
        members().slice(1).some(m=>attendanceValue(m['子どもID'],sid)[k]===undefined));
      update();
    }
    const notes = el('details',undefined,'family-notes');
    notes.open = state.openSessions.has(sid);
    notes.addEventListener('toggle',()=>{if(notes.isConnected) notes.open?state.openSessions.add(sid):state.openSessions.delete(sid);});
    const noteSummary = el('summary','連絡事項・当番メモ');
    notes.append(noteSummary);
    function guardianName(g, i) {
      if (!event) return '保護者当番';
      const name = g['表示名'];
      if (!name) return '保護者' + (i+1);
      return guardians().some(other => other !== g && other['表示名'] === name) ? name + '（' + (i+1) + '）' : name;
    }
    function row(member, guardian, index) {
      const mid = member?.['子どもID'], gid = guardian?.['保護者ID'];
      const name = member ? member['氏名'] : guardianName(guardian, index);
      const read = ()=>member?attendanceValue(mid,sid):offerValue(gid,sid);
      const write = patch=>member?markAttendance(mid,sid,patch):markOffer(gid,sid,patch);
      const tr = body.insertRow();
      const heading = el('th',name); heading.scope='row';
      if (!member) tr.className='family-duty';
      tr.append(heading);
      for (const [key,label] of member?childSlots(s):slots) {
        const td = tr.insertCell();
        if (member && event) td.colSpan=2;
        const group = el('div',undefined,'binary');
        const sync = ()=>[...group.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(read()[key]===(i===0))));
        for (const yes of [true,false]) {
          const b = button(yes?'○':'×',()=>{
            const patch = {[key]:read()[key]===yes?undefined:yes};
            if (!member) {
              const merged = {...read(),...patch};
              patch.slotsEdited = true;
              patch.available = slots.some(([k])=>merged[k]===true)?true:slots.every(([k])=>merged[k]===false)?false:undefined;
            }
            write(patch); sync(); refresh();
          });
          const action = member?(yes?'出席':'欠席'):(yes?'可能':'不可');
          b.setAttribute('aria-label',[day,name,member&&event?'終日':label,action].join(' '));
          group.append(b);
        }
        sync(); td.append(group);
      }
      const field = member?'連絡事項':'メモ';
      const lab = el('label',name+'の'+field);
      const input = el('input');
      input.type='text'; input.disabled=state.busy; input.value=read()[field]||'';
      input.placeholder=member?'遅刻・早退など':'当番について';
      if (input.value) noteSummary.textContent = '連絡事項・当番メモ（入力あり）';
      input.addEventListener('input',()=>{
        write({[field]:input.value});
        noteSummary.textContent = '連絡事項・当番メモ' + ([...notes.querySelectorAll('input')].some(n=>n.value)?'（入力あり）':'');
      });
      lab.append(input); notes.append(lab);
    }
    members().forEach(m => row(m));
    const respondents = dutyRespondents(s);
    if (event && respondents.length) {
      const timing = body.insertRow();
      timing.className = 'duty-head';
      timing.append(el('th','保護者の当番'), ...slots.map(([,label]) => el('th',label)));
    }
    respondents.forEach((g,i) => row(null,g,i));
    card.append(table);
    if (event && respondents.length > 1) card.append(el('small','当番は時間帯ごとに1人が回答すれば完了です。2人とも参加できる場合は両方に○をつけてください。','muted'));
    respondents.forEach((g,i) => {
      const offer = offerValue(g['保護者ID'],sid);
      if (typeof offer.available==='boolean' && offer.morning===undefined && offer.afternoon===undefined)
        card.append(el('small',guardianName(g,i)+'の以前の当番回答：'+(offer.available?'可能':'不可')+'（時間帯未指定）'));
    });
    if (copy) { copy.textContent=members()[0]['氏名']+'の出欠を兄弟の未回答に反映'; card.append(copy); }
    card.append(notes); refresh(); return card;
  }
  let initialView = window.WinterSample?.view;
  async function fetchCards() {
    if (state.cardLoading) return;
    state.cardLoading = true;
    try {
      state.cards = await api.request('parent_card');
      if (state.tab === 'card') {
        render();
        if (['flow','mc','maps'].includes(initialView)) {
          const mc = initialView === 'mc';
          const section = $('panel').querySelector(initialView==='maps' ? '#personal-layout' : mc ? '.stage-row[aria-pressed=true]' : '.day-schedule');
          const fold = section?.closest('details');
          if (fold) fold.open = true;
          const target = mc ? section : fold || section;
          if (target) requestAnimationFrame(() => target.scrollIntoView({block:'start'}));
        }
      }
      initialView = undefined;
    }
    catch (error) { if (state.tab === 'card') { const panel = $('panel'); panel.replaceChildren(el('p', error.message || '個人カードを読み込めませんでした。', 'error'), button('再試行', () => fetchCards())); } }
    finally { state.cardLoading = false; }
  }
  function winterCueCard(panel, data, who, sample) {
    const person = state.cardPerson;
    const items = data.stageItems.filter(t=>t.sessionId===state.cardSession).sort(BandShared.stageOrder);
    const mc = items.filter(t=>t.kind==='MC');
    const short = item => item.kind==='MC' ? 'MC '+(mc.indexOf(item)+1) : item.title;
    const select = el('select');
    select.setAttribute('aria-label','見本のMC担当を切り替え');
    select.append(el('option','ほかのMC担当を試す'));
    window.WinterSample.mcLines.forEach((cue,i)=>{
      const option=el('option','MC '+(i+1)+'　'+cue.label);
      option.value=cue.person;
      option.selected=person===cue.person;
      select.append(option);
    });
    select.addEventListener('change',()=>{
      const target=select.value;
      if (!select.selectedIndex) return;
      if (hasUnsavedAnswers() && !confirm('家庭を切り替えると未保存の回答が消えます。移動しますか？')) {
        select.selectedIndex=window.WinterSample.mcLines.findIndex(c=>c.person===person)+1;
        return;
      }
      const url=new URL(location.href);
      url.searchParams.set('person',target);
      location.assign(url.href);
    });
    const pick=el('label','見本のMC担当を切り替え（家庭も変更）','winter-picker');
    pick.append(select); sample.append(pick);
    const closing=el('details',undefined,'family-notes');
    closing.append(el('summary','アンコール後のひとこと（担当未指定）'),el('p','ありがとうございました！'));
    sample.append(closing);
    if (!panel) return;
    const card=el('section',undefined,'card winter-script');
    card.append(el('h2',who+'の出番'));
    const spoken=mc.filter(t=>t.roles[person]?.includes('話す担当'));
    function handoff(h) {
      return h.out ? h.label+'を'+h.other+'に渡す' : h.other+'から'+h.label+'を受け取る';
    }
    for (const item of spoken) {
      const i=items.indexOf(item);
      const block=el('article',undefined,'spoken');
      const before=i?short(items[i-1])+'のあと':'最初の出番';
      block.append(el('strong',short(item)+'　'+before,'cue-head'));
      const handovers=item.handoffs[person]||[];
      const receive=handovers.filter(h=>!h.out);
      const later=items.slice(i+1);
      const pass=later.find(t=>t.handoffs[person]?.some(h=>h.out));
      const incoming=receive.map(handoff).join('、') || '受け取り未設定';
      block.append(el('p','マイク案　'+incoming,'mic-step'));
      block.append(el('h3','自分のセリフ'),el('div',item.title,'script-copy'));
      const out=handovers.filter(h=>h.out).map(handoff);
      if (pass) out.push(...pass.handoffs[person].filter(h=>h.out).map(h=>short(pass)+'の前に'+handoff(h)));
      block.append(el('p','マイク案　'+(out.join('、')||'次の受け渡しは未設定'),'mic-step'));
      const next=later.find(t=>t.kind==='曲' && t.instruments[person]?.length);
      const unknown=later.slice(0,next?later.indexOf(next):later.length).filter(t=>t.kind==='曲'&&!t.stage.layoutId);
      const prep=el('div',undefined,'next-part');
      prep.append(el('strong','次に準備する楽器'));
      if (unknown.length) prep.append(el('div',unknown.map(short).join('・')+'は担当未確認'));
      prep.append(el('div',next ? next.instruments[person].join('・')+' ／ '+next.title : 'この後の楽器担当は登録されていません'));
      block.append(prep);card.append(block);
    }
    panel.append(card);
  }
  function printMemberCard(data, session, event, member, trigger) {
    const person = member['子どもID'], name = member['氏名'], id = session['予定ID'];
    const stage = data.stageItems.filter(t => t.sessionId === id && t.day !== '前日').sort(BandShared.stageOrder);
    const songs = stage.filter(t => t.kind === '曲');
    const mcs = stage.filter(t => t.kind === 'MC');
    const speaks = t => t.roles[person]?.includes('話す担当');
    const instruments = t => t.instruments[person] || [];
    const label = t => t.kind === 'MC' ? 'MC '+(mcs.indexOf(t)+1) :
      t.kind === '曲' ? (songs.indexOf(t)+1)+'曲目　'+t.title : t.title;
    const mic = t => (t.handoffs[person] || []).map(h => h.out ?
      h.label+'を'+h.other+'に渡す' : h.other+'から'+h.label+'を受け取る');
    const root = el('section', undefined, 'family-print');
    const controls = el('div', undefined, 'fp-controls');
    const options = el('div', undefined, 'fp-options');
    const top = window.scrollY;
    function close() {
      root.remove();
      document.body.classList.remove('family-printing');
      document.removeEventListener('keydown', escape);
      trigger.focus({preventScroll:true});
      window.scrollTo(0, top);
    }
    const escape = e => { if (e.key === 'Escape') close(); };
    const print = button('印刷・PDF保存', () => window.print(), undefined, 'primary');
    controls.append(button('‹ 戻る', close), print);
    root.append(controls, el('strong',name+'さんの分 ｜ 印刷する項目を選べます','fp-target'), options);
    function section(title) {
      const part = el('article', undefined, 'fp-sheet');
      const input = el('input');
      input.type = 'checkbox'; input.checked = true;
      input.addEventListener('change', () => {
        part.hidden = !input.checked;
        print.disabled = !options.querySelector('input:checked');
      });
      const pick = el('label');
      pick.append(input, title); options.append(pick); root.append(part);
      return part;
    }
    function heading(part, title) {
      const line = el('div', undefined, 'fp-heading');
      line.append(el('strong', name+' さん'), el('span', session['日付']+'　'+(event['本番名'] || '本番')));
      part.append(line, el('h2', title));
    }
    function row(part, key, text) {
      const line = el('div', undefined, 'fp-row');
      line.append(el('strong', key), el('span', text || '未定'));
      part.append(line);
    }
    const day = section('当日の流れ');
    heading(day, '当日の流れと自分の出番');
    const place = data.places.find(p => p['場所ID'] === session['場所ID']);
    row(day, '集合', (session['集合'] || '時間未定')+'　'+(place?.['名称'] || '場所未定'));
    row(day, '本番', (session['開始'] || '未定')+' 〜 '+(session['終了'] || '未定')+'　'+(event['会場'] || '会場未定'));
    row(day, '解散', session['解散']);
    row(day, '服装', event['衣装']);
    row(day, '持ち物', event['子どもの持ち物']);
    const duties = data.timelineItems.filter(t => t['予定ID'] === id && t['日区分'] !== '前日' &&
      t.scope !== 'ステージ進行' && String(t['担当']).split(',').includes(person)).sort(BandShared.compareTimeline);
    if (duties.length) day.append(el('h3','自分の予定'));
    for (const t of duties) {
      const title = t['内容'] === '子どもを引率して会場へ移動' ? 'みんなで会場へ移動' : t['内容'];
      row(day, t['時刻'] || '未定', [title, BandShared.timelinePlace(t,data.places), t['持ち物'], t['注意点']].filter(Boolean).join('　'));
    }
    day.append(el('h3','ステージの順番'));
    for (const t of stage) {
      const tasks = [...instruments(t), ...mic(t)];
      if (speaks(t)) tasks.push('★ セリフを読む');
      if (t.roles[person]?.includes('次の準備')) tasks.push('次の曲の準備');
      if (t.roles[person]?.includes('進行担当')) tasks.push('進行担当');
      if (t.kind === '曲' && !t.stage.layoutId) tasks.push('担当未確認');
      if (t.kind === 'MC' && !tasks.length) continue;
      const line = el('div', undefined, 'fp-step');
      line.append(el('span', label(t)), el('strong', tasks.join('・')));
      day.append(line);
    }
    const spoken = mcs.filter(speaks);
    if (spoken.length) {
      const script = section('MC台本');
      heading(script, name+'さんのMC台本');
      for (const t of spoken) {
        const part = el('section', undefined, 'fp-cue');
        const i = stage.indexOf(t);
        const cue = window.WinterSample.mcLines.find(c => c.id === t.id && c.text === t.title);
        part.append(el('h3', label(t)+'　'+(cue?.label || '自分のセリフ')));
        part.append(el('strong', i ? label(stage[i-1])+' のあと' : '最初の出番'));
        const hands = t.handoffs[person] || [];
        mic(t).forEach((text,j) => { if (!hands[j].out) part.append(el('div',text)); });
        part.append(el('div', t.title || '（台本未入力）', 'fp-lines'));
        mic(t).forEach((text,j) => { if (hands[j].out) part.append(el('div',text)); });
        const next = stage.slice(i+1).find(s => s.handoffs[person]?.length || speaks(s));
        if (next) (next.handoffs[person] || []).forEach((h,j) => {
          if (h.out) part.append(el('div', label(next)+'の前に'+mic(next)[j]));
        });
        if (stage[i+1]) part.append(el('strong', '次は　'+label(stage[i+1])));
        script.append(part);
      }
    }
    const mine = songs.filter(t => instruments(t).length);
    if (mine.length) {
      const maps = section('配置図');
      for (const t of mine) {
        const part = el('section', undefined, 'fp-map');
        heading(part, label(t));
        const layout = data.layouts.find(l => l.sessionId === id && l.id === t.stage.layoutId);
        if (layout) {
          const board = window.WinterSample.fixedBoard(layout, person);
          board.querySelectorAll('.winter-place:not(.is-mine) .winter-name').forEach(n => n.remove());
          part.append(board);
        } else part.append(el('p','配置図未登録　'+instruments(t).join('・')));
        maps.append(part);
      }
    }
    document.body.append(root);
    document.body.classList.add('family-printing');
    document.addEventListener('keydown', escape);
    window.scrollTo(0,0);
    controls.firstElementChild.focus({preventScroll:true});
  }

  function renderCards(panel) {
    if (!state.cards) { panel.append(el('p', '個人カードを読み込んでいます…', 'muted')); fetchCards(); return; }
    const data = state.cards; const sessions = (data.sessions || []).slice().sort((a,b) => a['日付'].localeCompare(b['日付']));
    const heading = el('section', undefined, 'card'); heading.append(el('h2', 'この家庭の個人カード'), el('p', '公開済みの本番だけを表示します。保護者と子どもを切り替え、各人の担当を確認できます。', 'muted'), button('個人カードを再読み込み', () => { state.cards = undefined; render(); })); panel.append(heading);
    if (!sessions.length) { panel.append(el('section', '公開済みの本番はありません。', 'card')); return; }
    if (!sessions.some(s => s['予定ID'] === state.cardSession)) state.cardSession = (sessions.find(s=>s['予定ID']===window.WinterSample?.extraId)||sessions[0])['予定ID'];
    const children = SantaLines.cardMembers(state.cardSession, data.members || []);
    const people = [...(data.guardians || []).map(person => [person['保護者ID'], `保護者：${person['表示名']}`]), ...children.map(person => [person['子どもID'], `子ども：${SantaLines.memberName(state.cardSession,person['氏名'],person['子どもID'])}`])];
    if (!people.some(([id]) => id === state.cardPerson)) state.cardPerson = (window.WinterSample && children[0]?.['子どもID']) || people[0]?.[0] || '';
    if (window.WinterSample && state.cardSession==='WINTER-SHOW') {
      panel.replaceChildren();
      renderWinterCard(panel,data,sessions,people,data.events.find(e=>e['予定ID']===state.cardSession)||{});
      return;
    }
    panel.append(pills(sessions.map(session => [session['予定ID'], `${session['日付']} ${(data.events || []).find(event => event['予定ID'] === session['予定ID'])?.['本番名'] || '本番名未設定'}`]), state.cardSession, id => { state.cardSession = id; render(); }, '個人カードの本番'), pills(people, state.cardPerson, id => { state.cardPerson = id; render(); }, '個人カードの対象'));
    const event = (data.events || []).find(event => event['予定ID'] === state.cardSession);
    panel.append(SantaLines.roster(state.cardSession));
    if (window.WinterSample) {
      const who = people.find(([id])=>id===state.cardPerson)?.[1];
      const summary = el('section',undefined,'card');
      summary.append(el('h2',who+'の担当早見表'));
      const duties = data.timelineItems.filter(t=>t['予定ID']===state.cardSession && t.scope==='当日進行' &&
        String(t['担当']||'').split(',').includes(state.cardPerson));
      const cues = data.stageItems.filter(t=>t.sessionId===state.cardSession && t.roles?.[state.cardPerson]?.length)
        .sort(BandShared.stageOrder);
      if (!cues.length) duties.forEach(d=>summary.append(el('p',d['時刻']+'　'+d['内容'])));
      for (const cue of cues) {
        if (state.cardSession==='WINTER-SHOW' && cue.kind==='MC') continue;
        const line = el('details',undefined,'family-notes');
        const label = el('summary',cue.title);
        label.append(el('div',cue.roles[state.cardPerson].join('・'),'success'));
        const layout = data.layouts.find(l=>l.id===cue.stage.layoutId && l.sessionId===cue.sessionId);
        if (layout) {
          line.append(label);
          BandShared.renderLayout(line,layout,null,state.cardPerson);
          summary.append(line);
        } else if(SantaLines.active(cue)){
          const part=el('div');
          SantaLines.render(part,cue.title);
          summary.append(part,el('p',cue.roles[state.cardPerson].join('・')));
        } else summary.append(el('p',cue.title+'　'+cue.roles[state.cardPerson].join('・')));
      }
      if (!cues.length && !duties.length) summary.append(el('p','担当の登録はありません。'));
      if (summary.childElementCount>1) panel.append(summary);

    }
    const info = el('section', undefined, 'card'); info.append(el('h2', event?.['本番名'] || '本番名未設定', 'event-title'), el('p', `${sessions.find(session => session['予定ID'] === state.cardSession)['日付']} · 本番`, 'eyebrow')); [['会場', '会場'], ['衣装', '衣装'], ['子どもの持ち物', '子どもの持ち物'], ['全体連絡', '全体連絡']].forEach(([label,key]) => { if (event?.[key]) info.append(el('p', `${label}：${SantaLines.notice(state.cardSession,event[key])}`)); }); panel.append(info);
    const dayCard = el('section', undefined, 'card');
    const selected = sessions.find(session => session['予定ID'] === state.cardSession);
    const schedule = BandShared.renderDaySchedule(dayCard, selected, data.daySchedule || [], data.places || []);
    if (schedule && window.WinterSample) schedule.querySelector('h3').prepend(dateLabel(selected['日付'])+'　');
    panel.append(dayCard);
    const stageItems = (data.stageItems || []).filter(item=>item.sessionId===state.cardSession);
    BandShared.renderProgress(panel,stageItems,(data.layouts || []).filter(layout=>layout.sessionId===state.cardSession),state.cardPerson,'parent-'+state.cardSession,initialView === 'mc' ? 'MC' : '');
    const assigned = (data.timelineItems || []).filter(item => item['予定ID'] === state.cardSession && String(item['担当'] || '').split(',').includes(state.cardPerson));
    const card = el('section', undefined, 'card personal-timeline'); card.append(el('h2', `${people.find(([id]) => id === state.cardPerson)?.[1] || '選択した人'}の担当`));
    if (!assigned.length && !stageItems.some(item=>item.roles?.[state.cardPerson]?.length)) card.append(el('p', 'この人に割り当てられた進行項目はありません。担当なしと欠席は別です。出欠は「出欠・当番回答」で確認してください。', 'muted'));
    for (const day of ['前日', '当日']) { const items = assigned.filter(item => item['日区分'] === day); if (!items.length) continue; card.append(el('h3', day)); items.forEach(item => { const section = el('article', undefined, 'slot'); section.append(el('h3', `${item['時刻'] || '時刻未設定'} · ${item['内容']}`)); if (item['種別']) section.append(el('p', item['種別'], 'badge')); section.append(el('p', `場所：${BandShared.timelinePlace(item, data.places || []) || '未定'}`)); if (item['持ち物']) section.append(el('p', `持ち物：${item['持ち物']}`)); if (item['注意点']) section.append(el('p', `注意点：${item['注意点']}`, 'note')); card.append(section); }); }
    const stageRoles=stageItems.filter(item=>item.roles?.[state.cardPerson]?.length).sort(BandShared.stageOrder);
    if(stageRoles.length){card.append(el('h3','演奏中のあなたの役割'));stageRoles.forEach(item=>{const section=el('article',undefined,'slot');section.append(el('h3',`${item.day} ${item.kind} · ${item.title}`),el('p',item.roles[state.cardPerson].join('・')));if(SantaLines.active(item))SantaLines.render(section.firstChild,item.title);BandShared.stageSummary({...item,stage:{...item.stage,layoutName:(data.layouts || []).find(l=>l.id===item.stage.layoutId)?.name}}).forEach(line=>section.append(el('p',line)));card.append(section);});}
    const layouts = (data.layouts || []).filter(layout => layout.sessionId === state.cardSession);
    if (layouts.length) { const link = el('a', '公開配置図を確認'); link.href = '#personal-layout'; card.append(link); }
    panel.append(card);
    if (layouts.length && !(window.WinterSample && state.cardSession==='WINTER-SHOW')) { const section = el('section', undefined, 'card'); section.id = 'personal-layout'; section.append(el('h2', '公開配置図')); layouts.forEach(layout => BandShared.renderLayout(section, layout, null, state.cardPerson)); panel.append(section); }
  }
  function renderGuide(panel) {
    const references = state.data.references || {};
    if (references.status !== 'ready') { panel.append(el('section', '当番ガイド・年間本番一覧は、管理者が元の資料をアプリへ取り込むと表示されます。', 'card warning')); return; }
    panel.append(pills([['duty', '当番ガイド'], ['events', '年間本番一覧']], state.guideTab, id => { state.guideTab = id; render(); }, 'ガイドの種類'));
    if (state.guideTab === 'duty') renderDutyGuide(panel, references.guide || {}); else renderAnnualEvents(panel, references.annualEvents || []);
  }
  function renderDutyGuide(panel, guide) {
    const items = guide.items || [];
    let card, list;
    items.forEach(item => {
      if (item.type === '見出し') { card = el('section', undefined, 'card guide-step'); const body = el('div'); body.append(el('h2', item.content)); card.append(el('strong', String((panel.querySelectorAll('.guide-step').length) + 1)), body); panel.append(card); list = undefined; return; }
      if (!card) { card = el('section', undefined, 'card guide-intro'); card.append(el('h2', '当番ガイド')); panel.append(card); }
      if (item.type === '手順') { if (!list) { list = el('ul', undefined, 'checklist'); card.append(list); } list.append(el('li', item.content)); }
      else card.append(el('p', item.content, item.content.startsWith('※') ? 'notice' : 'muted'));
    });
  }
  function renderAnnualEvents(panel, events) {
    const intro = el('section', '例年の本番候補と準備の目安です。実施が決まった本番は、管理者が正式な本番予定として作成・公開します。', 'card guide-intro'); panel.append(intro);
    const months = [...new Set(events.map(event => event.month).filter(Boolean))]; let selected = 'all'; const list = el('section', undefined, 'event-list');
    const draw = () => { list.replaceChildren(); events.filter(event => selected === 'all' || event.month === selected).forEach(event => list.append(eventCard(event))); };
    panel.append(pills([['all', 'すべて'], ...months.map(month => [month, month])], selected, value => { selected = value; draw(); }, '月で絞り込み'), list); draw();
  }
  function eventCard(event) {
    const details = document.createElement('details'); details.className = 'card event-card'; const summary = document.createElement('summary'); const title = el('span'); title.append(el('strong', event.name), el('small', `${event.schedule || '日程未定'} · ${event.venue || '場所未定'}`)); summary.append(el('span', event.month, 'event-month'), title, el('span', '›', 'event-arrow')); details.append(summary);
    const body = el('div', undefined, 'event-detail'); const facts = el('dl', undefined, 'event-facts'); [['演奏時間', event.duration], ['楽器運び', event.transport], ['演奏できる楽器', event.instruments], ['事前打合せ', event.meeting]].forEach(([label, value]) => { const item = el('div'); item.append(el('dt', label), el('dd', value || '未定')); facts.append(item); }); body.append(facts); if (event.notes) body.append(el('p', event.notes, 'notice')); details.append(body); return details;
  }
  async function save() {
    if (state.busy) return;
    if (!hasUnsavedAnswers()) { if (state.saveFeedback.kind !== 'saved') setSaveFeedback('neutral', '保存する変更はありません。'); return; }
    state.busy = true; render(); setSaveFeedback('saving', '保存中です…');
    let result;
    try {
      const attendance = [...state.attendance.entries()].map(([key, row]) => { const [memberId, sessionId] = key.split('|'); return { memberId, sessionId, morning: row.morning === undefined ? null : row.morning, afternoon: row.afternoon === undefined ? null : row.afternoon, note: row['連絡事項'] || '', guardianId: state.guardianId }; });
      const dutyOffers = [...state.offers.entries()].map(([key, row]) => { const [guardianId, sessionId] = key.split('|'); return { guardianId, sessionId, available: row.available === undefined ? null : row.available, ...(row.slotsEdited?{morning:row.morning===undefined?null:row.morning,afternoon:row.afternoon===undefined?null:row.afternoon}:{}), note: row['メモ'] || '' }; });
      await api.request('save_parent_month', { attendance, dutyOffers });
      state.savedDrafts = true;
      try { await load(); result = ['saved', '保存しました。']; }
      catch (error) { result = ['saved', `保存は完了しましたが、画面の更新に失敗しました：${error.message || '読み込めませんでした。'} 再読み込みして確認してください。`]; }
    } catch (error) { result = ['error', `保存できませんでした：${error.message || 'もう一度お試しください。'} 入力内容はこの画面に残っています。`]; }
    finally { state.busy = false; render(); if (result) setSaveFeedback(...result); }
  }
  async function load() {
    const next = await api.request('parent_bootstrap'); if(next.performanceVersion !== 2) throw new Error('保存APIの更新が必要です。旧APIへの入力を停止しました。'); state.data = next; state.cards = undefined; state.attendance.clear(); state.offers.clear(); state.savedDrafts = false; setSaveFeedback('idle', '');
    state.monthId = preferredMonth(inputMonths());
    state.guardianId = window.WinterSample?.ownFamily ? 'G001' : guardians()[0]?.['保護者ID'] || '';
    $('connection').hidden = true; $('workspace').hidden = false; render();
  }
  async function connect() { try { api.configure($('api-url').value.trim()); await load(); message('接続しました。'); } catch (error) { message(error.message || '接続できませんでした。', true); } }
  $('connect').addEventListener('click', connect);
  window.addEventListener('beforeunload', event => {
    if (hasUnsavedAnswers()) { event.preventDefault(); event.returnValue = ''; }
  });
  if (!api.hasToken) message('保護者用の招待URL（parent.html?k=…）から開いてください。', true);
  else if (!api.endpoint) { $('connection').hidden = false; message('初回の接続先を設定してください。'); }
  else load().then(() => message('')).catch(error => message(error.message || '読み込めませんでした。', true));
  if (window.WinterSample) window.WinterSample.homeData=()=>({
    monthId:state.monthId, data:state.data, sessions:inputSessions(),
    pending:s=>!progress(s).complete
  });
})();
