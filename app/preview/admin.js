'use strict';
(() => {
  const api = BandAPI.create('a');
  const $ = id => document.getElementById(id);
  const bool = v => v === true || v === 'true' || v === 1 || v === '1' || v === '○';
  const roles = ['当番'];
  const tabs = window.WinterSample ? [
    ['plan', '予定・当番', '📅', '練習日・当番決め'],
    ['event', '本番準備', '🎺', '曲順・MC・配置図'],
    ['more', '管理・設定', '⚙️', '名簿・締切・公開']
  ] : [['plan', '予定・当番'], ['event', '本番'], ['more', 'その他']];
  const utilityTabs = [['deadline', '締切設定'], ['notify','LINE自動通知'], ['groups','LINE通知先設定'], ['roster', '名簿'], ['references', 'ガイド'], ['publish', '共有日程・公開']];
  const accessDemo = window.WinterSample && !WinterSample.trial;
  if (accessDemo) utilityTabs.push(['access','管理者・年度更新']);
  const dirty = { sessions: new Set(), selfPractice: new Set(), dutyAssignments: new Set(), teacherAvailability: new Set(), teachers: new Set(), events: new Set(), timelineItems: new Set(), layouts: new Set(), instruments: new Set(), guideItems: new Set(), annualEvents: new Set() };
  const familyAddDraft = {}; let familyAddOpen = false;
  const newSessionIds = new Set(), newMonthIds = new Set(), savedSessions = new Map(), savedTimelinePlaces = new Map(), placeAddDrafts = new Map();
  let sessionAddDraft = null;
  let planView = 'attendance';
  const editSections = new Set();
  let selectedPlan = null, planFilter = 'すべて', pastOpen = false;
  const hasPendingFamily = () => Object.values(familyAddDraft).some(value => String(value).trim());
  const timeFields = BandPracticePlan.timeKeys;
  const protectedTimes = new Map(), practiceNotices = new Map(), practiceSlotDrafts = new Map();
  const today = new Date();
  let monthId = window.WinterSample?.demoMonth || window.WinterSample?.month || `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  let tab = window.WinterSample ? (window.WinterSample.returnTab==='home'?'event':window.WinterSample.returnTab) : 'plan', rosterTab = 'families', data, busy = false, monthDirty = false, rosterDirty = false, deadlineDraft, rosterDraft = [];
  if (accessDemo && WinterSample.view === 'access') tab = 'access';
  const dutyKey = r => [r['予定ID'], r['役割'], r['区分']].join('|');
  const availabilityKey = r => [r['先生ID'], r['予定ID'], r['枠']].join('|');
  const proxyEditing = new Set();
  const guideKey = r => r.id;
  const annualEventKey = r => r.id;
  const eventKey = r => r['予定ID'];
  const timelineKey = r => r['項目ID'];
  const rosterKeys = { teachers: r => r['先生ID'] };
  const monthKey = value => String(value || '').trim().slice(0, 7);
  const teacherIds = value => [...new Set(String(value || '').split(',').map(id => id.trim()).filter(Boolean))];
  const practiceTimes = session => {
    if (session['種別'] === '本番') return {};
    const am = (session['実施有無_am'] || '実施') !== 'なし', pm = (session['実施有無_pm'] || '実施') !== 'なし';
    if (am && pm) return { '集合': '09:45', '開始': '10:00', '終了': '15:00', '解散': '15:15' };
    if (am) return { '集合': '09:45', '開始': '10:00', '終了': '12:00', '解散': '12:15' };
    if (pm) return { '集合': '12:45', '開始': '13:00', '終了': '15:00', '解散': '15:15' };
    return {};
  };
  const currentMonth = () => data.months.find(m => monthKey(m['月ID']) === monthKey(monthId));
  const eventTitle = session => data.events.find(event => event['予定ID'] === session['予定ID'])?.['本番名']?.trim() || '本番名未設定';
  const sessions = () => data.sessions.filter(s => monthKey(s['月ID']) === monthKey(monthId)).sort((a, b) => a['日付'].localeCompare(b['日付']));
  const active = name => data.masters[name].filter(r => bool(r['在籍']));
  function memberGradeKey(member) {
    const value = String(member['学年'] || '').trim();
    if (!value) return [9, 99];
    if (value.includes('年長')) return [0, 0];
    const number = Number(value.match(/\d+/)?.[0] || 99);
    const level = value.includes('中') ? 2 : value.includes('高') ? 3 : 1;
    return [level, number];
  }
  const sortedMembers = () => active('members').slice().sort((a, b) => {
    const [aLevel, aGrade] = memberGradeKey(a); const [bLevel, bGrade] = memberGradeKey(b);
    return aLevel - bLevel || aGrade - bGrade || String(a['氏名'] || '').localeCompare(String(b['氏名'] || ''), 'ja');
  });
  const hasChanges = () => Boolean(sessionAddDraft) || newMonthIds.size > 0 || hasPendingFamily() || monthDirty || rosterDirty || Object.values(dirty).some(set => set.size);
  function el(tag, text, className) { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (className) n.className = className; return n; }
  function button(label, click, selected, className) {
    const n = el('button', label, className); n.type = 'button'; n.addEventListener('click', click);
    if (selected !== undefined) n.setAttribute('aria-pressed', String(selected)); return n;
  }
  function field(label, value, change, type = 'text') {
    const wrap = el('label', label); const input = el(type === 'textarea' ? 'textarea' : 'input');
    if (type !== 'textarea') input.type = type;
    input.value = value || ''; input.addEventListener('input', () => change(input.value)); wrap.append(input); return wrap;
  }
  function check(label, value, change) {
    const wrap = el('label'); const input = el('input'); input.type = 'checkbox'; input.checked = bool(value);
    input.addEventListener('change', () => change(input.checked)); wrap.append(input, document.createTextNode(label)); return wrap;
  }
  function pills(options, value, change, label) {
    const wrap = el('div', undefined, 'pills'); wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', label);
    for (const [id, name] of options) { const choice = button(name, () => { if (change(id) === false) return; Array.from(wrap.children).forEach(node => node.setAttribute('aria-pressed', String(node === choice))); }, value === id); wrap.append(choice); } return wrap;
  }
  function picker(label, options, value, change, emptyLabel = '未設定') {
    const wrap = el('div'); wrap.append(el('h3', label));
    const list = pills([['', emptyLabel], ...options], value || '', change, label);
    if (options.length > 8) wrap.append(field(`${label}を絞り込み`, '', q => { for (const b of list.children) b.hidden = Boolean(q) && !b.textContent.includes(q) && b.textContent !== emptyLabel; }, 'search'));
    wrap.append(list); return wrap;
  }
  function guardianSelect(label, options, value, change) {
    const wrap = el('label', label), select = document.createElement('select');
    select.setAttribute('aria-label', label);
    const choices = [['', '未設定'], ...options];
    if (value && !choices.some(([id]) => id === value)) choices.push([value, '旧担当（現在の名簿外）']);
    choices.forEach(([id, name]) => { const option = el('option', name); option.value = id; select.append(option); });
    select.value = value || ''; select.addEventListener('change', () => change(select.value)); wrap.append(select); return wrap;
  }
  let messageTimer; function message(text, error = false) { clearTimeout(messageTimer); if (!error && !/中です…$/.test(text)) messageTimer = setTimeout(() => { $('message').textContent = ''; }, 4000); $('message').textContent = text; $('message').className = error ? 'error' : ''; $('message').setAttribute('role', error ? 'alert' : 'status'); }
  function confirmRemoval(name, callback) {
    const backdrop = el('div', undefined, 'confirm-backdrop'); const dialog = el('section', undefined, 'confirm-dialog'); dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true'); dialog.setAttribute('aria-label', '削除の確認');
    dialog.append(el('h2', '削除しますか？'), el('p', `「${name || 'この項目'}」を現在の名簿から外します。保存前なら再読み込みで戻せます。`));
    const cancel = button('キャンセル', () => backdrop.remove()); const remove = button('削除', () => { backdrop.remove(); callback(); }, undefined, 'danger'); dialog.append(el('div', undefined, 'row')); dialog.lastChild.append(cancel, remove); backdrop.append(dialog); backdrop.addEventListener('click', event => { if (event.target === backdrop) backdrop.remove(); }); document.body.append(backdrop); cancel.focus();
  }
  function mark(collection, key) { $('operation-result').hidden = true; dirty[collection].add(key); updateSaveState(); }
  function markRoster() { $('operation-result').hidden = true; rosterDirty = true; updateSaveState(); }
  const monthName = () => monthId.replace('-', '年') + '月';
  const sessionLabel = s => dayLabel(s['日付']) + ' ' + (s['種別'] === '本番' ? eventTitle(s) : s['種別']);
  const sharedNow = s => Boolean(data.shared?.sessions.some(row => row['予定ID'] === s['予定ID']));
  const revised = s => window.WinterSample && sharedNow(s) && s['確定状態'] === '下書き';
  const unpublished = () => sessions().filter(s => !newSessionIds.has(s['予定ID']) && (!sharedNow(s) || revised(s)));
  function scheduleChanged(s) {
    const id = s['予定ID'];
    return dirty.sessions.has(id) || dirty.selfPractice.has(id) || dirty.events.has(id)
      || [...dirty.dutyAssignments].some(key => key.startsWith(id + '|'))
      || data.layouts.some(r => r.sessionId === id && dirty.layouts.has(r.id))
      || data.timelineItems.some(r => r['予定ID'] === id && dirty.timelineItems.has(timelineKey(r)));
  }
  function stateBadge(s) {
    const badge = el('span');
    badge.dataset.scheduleState = s['予定ID'];
    setBadge(badge,s);
    return badge;
  }
  function setBadge(badge,s) {
    const pending = scheduleChanged(s), live = sharedNow(s);
    badge.className = 'schedule-state ' + (pending ? 'pending' : live && !revised(s) ? 'live' : 'draft');
    badge.textContent = pending ? '未保存' : !data.shared ? '公開状況不明' : revised(s) ? '変更は未公開' : live ? '公開中' : '下書き';
  }
  function showResult(text) {
    const result = $('operation-result');
    result.textContent = text;
    result.hidden = false;
    $('workspace').scrollIntoView({block:'start'});
  }
  function askAction(title, lines, targets, action, danger = false) {
    return new Promise(resolve => {
      const dialog = el('dialog',undefined,'session-add-dialog action-review');
      dialog.setAttribute('aria-label',title);
      dialog.append(el('h2',title));
      lines.forEach(line => dialog.append(el('p',line)));
      if (targets.length) {
        const list = el('ul');
        targets.forEach(text => list.append(el('li',text)));
        dialog.append(list);
      }
      dialog.append(el('p','プレビュー専用です。このブラウザー内だけに反映されます。','muted'));
      const actions = el('div',undefined,'review-buttons');
      const cancel = button('キャンセル', () => dialog.close());
      actions.append(cancel,button(action,() => dialog.close('ok'),undefined,danger ? 'danger' : 'primary'));
      dialog.append(actions);
      dialog.addEventListener('close', () => { dialog.remove(); resolve(dialog.returnValue === 'ok'); }, {once:true});
      document.body.append(dialog); dialog.showModal(); cancel.focus();
    });
  }
  async function requestSave() {
    const invalidTime = $('panel').querySelector('.session-clock:invalid');
    if (invalidTime) {
      for (let node=invalidTime.parentElement; node; node=node.parentElement) {
        if (node.tagName==='DETAILS') node.open=true;
      }
      invalidTime.focus();
      invalidTime.reportValidity();
      return;
    }
    if (busy || !hasChanges()) return;
    const blankMC = data.timelineItems.find(t=>t['種別']==='MC' && t['有効']!==false &&
      dirty.timelineItems.has(timelineKey(t)) && !String(t['内容']||'').trim());
    if (blankMC) {
      const field = [...document.querySelectorAll('.mc-inline textarea')].find(t=>t.closest('[data-item-id]').dataset.itemId===timelineKey(blankMC));
      message('空欄のMCがあります。台本を入力するか、不要な場合は詳細から削除してください。',true);
      field?.focus();
      return;
    }
    if (hasPendingFamily()) { message('名簿で入力中の家庭を追加するか、キャンセルしてください。',true); return; }
    const affected = sessions().filter(scheduleChanged);
    const live = affected.filter(sharedNow);
    const lines = ['全タブの変更をまとめて保存します。'];
    if (affected.length) {
      if (window.WinterSample) {
        if (live.length) lines.push('再公開するまで、保護者には変更前の内容が表示されます。個人カードの印刷も引き続きできます。');
        if (live.length < affected.length) lines.push('新しい予定は出欠の回答画面にだけ表示されます。');
      } else if (!data.shared) lines.push('現在の公開状況は不明です。公開中の予定は共有日程から外れます。');
      else if (live.length) lines.push('公開中の' + live.length + '件は共有日程から一時的に外れます。再表示には月の公開が必要です。');
      else lines.push('下記の予定は下書きになります。共有日程にはまだ表示されません。');
      if (!window.WinterSample) lines.push('出欠の回答画面には、下書きの予定も表示されます。');
    }
    const targets = affected.map(s => sessionLabel(s) + (sharedNow(s) ? (window.WinterSample ? '　変更は未公開' : '　公開中 → 下書き') : '　→ 下書き'));
    if (rosterDirty || dirty.teachers.size || dirty.instruments.size) targets.push('名簿・楽器の変更');
    if (monthDirty) targets.push('月の設定');
    if (dirty.guideItems.size || dirty.annualEvents.size) targets.push('ガイド・本番候補');
    if (dirty.teacherAvailability.size) targets.push('先生の可否');
    if (!await askAction('保存内容の確認',lines,targets,affected.length ? '下書きに保存' : '変更を保存')) return;
    await run(async () => {
      await saveChanges();
      const left = unpublished().length;
      if (window.WinterSample && left && affected.length) {
        showResult('下書きを保存しました。次は「'+$('go-publish').textContent+'」で対象を確認できます。');
        return;
      }
      showResult('保存しました。' + (left ? monthName() + 'の下書きは' + left + '件です。「公開内容を確認」で対象を確認できます。' : ''));
    }, '');
  }
  function updateSaveState() {
    if (!data) return;
    const changed = hasChanges(), drafts = unpublished().length;
    const count = sessions().filter(s => !newSessionIds.has(s['予定ID'])).length;
    const live = window.WinterSample ? sessions().filter(sharedNow).length : count - drafts;
    const revisions = window.WinterSample ? unpublished().filter(revised).length : 0;
    if (window.WinterSample) $('go-publish').textContent = Number(monthId.slice(-2))+'月分の公開内容を確認';
    const browsing = tab === 'event' && Boolean($('show-list-title'));
    $('workspace').classList.toggle('show-browsing',browsing);
    $('month-title').textContent = monthName();
    $('save-state').textContent = (changed ? '未保存の変更あり\n' : '') + (!data.shared ? '公開状況を再確認' :
      count ? '公開中 ' + live + '件' + (revisions ? '（うち変更未公開 '+revisions+'件）' : '') + (drafts>revisions ? (window.WinterSample?' ／ 新規下書き ':' ／ 下書き ') + (drafts-revisions) + '件' : '') : '保存済みの予定なし');
    $('workspace').classList.toggle('save-needed', changed);
    $('workspace').classList.toggle('event-view',tab === 'event');

    $('save').textContent = sessions().some(scheduleChanged) ? '下書きを保存' : '変更を保存';
    $('save').disabled = busy || !changed;
    $('save').hidden = !changed;
    $('go-publish').hidden = tab === 'publish' || changed || !data.shared || !drafts;
    document.querySelectorAll('[data-schedule-state]').forEach(badge => {
      const s = data.sessions.find(row => row['予定ID'] === badge.dataset.scheduleState);
      if (s) setBadge(badge,s);
    });
    const publish = $('publish-month'); if (publish) publish.disabled = busy || hasChanges() || !data.shared || (!drafts && !data.siteMonths) || missing().length > 0;
  }
  async function run(task, success) {
    if (busy) return;
    busy = true; $('workspace').disabled = true; $('connect').disabled = true;
    $('operation-result').hidden = true; message('処理中です…'); if (data) updateSaveState();
    try { await task(); if (success !== undefined) message(success); }
    catch (error) {
      if (error.code === 'unauthorized' || error.code === 'forbidden') { data = undefined; $('panel').replaceChildren(); $('workspace').hidden = true; api.forget(); }
      if (data) {
        data.shared = null; // Do not reuse a stale count after an uncertain save.
        $('reminder')?.replaceWith(missingStatus());
        const badge = document.querySelector('.winter-bottom .missing-badge');
        if (badge) { badge.hidden = true; badge.parentElement.removeAttribute('aria-label'); }
      }
      if (!data && api.hasToken) { $('connection').hidden = false; $('api-url').value = api.endpoint; }
      if (data && tab === 'publish') render();
      $('message').scrollIntoView({block:'nearest'});
      message(error.message || '接続に失敗しました。再読み込みして確認してください。', true);
    } finally { busy = false; $('workspace').disabled = false; $('connect').disabled = false; if (data) updateSaveState(); }
  }
  let repeatOpened=false;
  async function load() {
    const next = await api.request('admin_bootstrap'); if(next.performanceVersion !== 2) throw new Error('保存APIの更新が必要です。旧APIへの保存を停止しました。管理者に確認してください。'); data = next; rosterDraft = buildRosterDraft();
    const familyView = window.WinterSample?.view;
    if (['family-flow','family-mc','family-maps'].includes(familyView) && !window.WinterSample.trial &&
        data.sessions.some(s => s['予定ID'] === window.WinterSample.extraId && s['確定状態'] === '公開')) {
      const destination = familyView.slice('family-'.length);
      location.replace('parent.html?sample=winter&demo=roles&view='+destination+'&v=map1');
      return;
    }
    protectedTimes.clear(); practiceNotices.clear(); practiceSlotDrafts.clear();
    newSessionIds.clear(); newMonthIds.clear(); savedSessions.clear(); sessionAddDraft = null;
    data.sessions.forEach(session => savedSessions.set(session['予定ID'], { ...session }));
    savedTimelinePlaces.clear(); data.timelineItems.forEach(item => savedTimelinePlaces.set(item['項目ID'], item['場所ID'] || '')); placeAddDrafts.clear();
    Object.keys(familyAddDraft).forEach(key => delete familyAddDraft[key]); familyAddOpen = false;
    data.sessions.forEach(session => protectedTimes.set(session['予定ID'], new Set(timeFields.filter(key => session[key] !== undefined && session[key] !== ''))));
    Object.values(dirty).forEach(set => set.clear()); monthDirty = false; rosterDirty = false; deadlineDraft = undefined;
    $('connection').hidden = true; $('workspace').hidden = false; render();
    if (new URLSearchParams(location.search).get('copy')==='1' && !repeatOpened) {
      repeatOpened=true; repeatURL(); openRepeat();
    }
  }
  const myFamilyLink=$('my-family-link');
  if (myFamilyLink) myFamilyLink.addEventListener('click',()=>{
    const url=new URL(myFamilyLink.href);
    url.searchParams.set('month',monthId);
    url.searchParams.set('back',document.documentElement.classList.contains('winter-at-home')?'home':tab);
    myFamilyLink.href=url.href;
  });
  function render() {
    $('workspace').classList.toggle('agenda-view', tab === 'plan' && !selectedPlan);
    $('operation-result').hidden = true;
    const navigationButton = ([id, label, icon, hint]) => {
      const b = button(label, () => {
        selectedPlan = null;
        if (id === 'event') {
          showDirectory = !fromHome;
          directoryReturn = fromHome;
          fromHome = false;
          lastShowId = '';
        }
        tab = id;
        render();
        const target = $('tabs').querySelector('[aria-pressed="true"]');
        target.focus({preventScroll:true});
      }, tab === id);
      if (icon) {
        const symbol = el('span', icon, 'nav-symbol');
        symbol.setAttribute('aria-hidden', 'true');
        b.classList.add('winter-tab');
        b.replaceChildren(symbol, el('span', label), el('small', hint));
      }
      b.setAttribute('aria-controls', 'panel');
      return b;
    };
    $('tabs').replaceChildren(...tabs.map(navigationButton));
    const panel = $('panel');
    panel.replaceChildren();
    const utility = utilityTabs.find(([id]) => id === tab);
    panel.classList.toggle('settings-view', Boolean(utility) || tab === 'more');
    if (utility) {
      const more = $('tabs').lastElementChild;
      more.setAttribute('aria-pressed', 'true');
      panel.append(button('‹ ' + tabs.find(([id]) => id === 'more')[1] + 'に戻る', () => more.click(), undefined, 'settings-back'));
    }
    ({ access: () => WinterAccess.render(panel,active,rosterDirty || dirty.teachers.size || hasPendingFamily()),
      more: renderMore, notify: renderNotify, groups:()=>LineGroups.render(panel,()=>openLineTab("notify")), deadline: renderDeadline, plan: renderPlan, schedule: renderSchedule, duty: renderDuty, event: renderEvent, publish: renderPublish, roster: renderRoster, references: renderReferences })[tab]();
    updateSaveState();
  }
  function openLineTab(next) { tab=next; render(); window.scrollTo(0,0); }
  function missingStatus() {
    return el('p', '未回答数を確認できません。保存状態を確認してから再読み込みしてください。', 'warning');
  }
  function renderNotify() {
    if (!data.shared) { $('panel').append(missingStatus()); return; }
    LinePreview.render($('panel'), {
      openGroups:()=>openLineTab('groups'),
      monthId, deadline:currentMonth()?.['保護者入力締切']||'',
      pending:missingFamilies().size, unsaved:hasChanges(),
      openDeadline:()=>{tab='deadline';render();window.scrollTo(0,0);}
    });
  }
  function renderMore() {
    const panel = $('panel');
    const month = el('div', undefined, 'agenda-head');
    month.append(el('h2', monthName()), button('月を変更', openMonthPicker));
    panel.append(month);
    const deadline = deadlineDraft?.parentDeadline ?? currentMonth()?.['保護者入力締切'];
    const hints = {
      deadline: '保護者の出欠回答　' + (deadline || '期限なし') + (monthDirty ? '（未保存）' : ''),
      groups: '年度の切り替え・テスト送信（見本）',
      notify: '通知の設定・シミュレーション（送信なし）',
      publish: '予定・当番が決まったら月ごとに共有',
      access: '管理者の追加・交代、卒業・退任の確認',
      roster: '家庭・子ども・先生・使用楽器',
      references: '当番の手順と注意事項'
    };
    const group = ids => {
      const list = el('div', undefined, 'card settings-list');
      for (const key of ids) {
        const [, label] = utilityTabs.find(([id]) => id === key);
        const row = button(undefined, () => {
          tab = key; render();
          if(key==='access')window.scrollTo(0,0);
          panel.querySelector('.settings-back').focus({preventScroll:true});
        });
        row.setAttribute('aria-label', label);
        row.append(el('strong', label), el('small', hints[key]));
        list.append(row);
      }
      panel.append(list);
    };
    group(['deadline', 'groups', 'notify', 'publish']);
    panel.append(el('h2', '登録・資料'));
    group(accessDemo ? ['roster', 'access', 'references'] : ['roster', 'references']);
    const music=button(undefined,()=>PracticeMusic.settings());
    music.setAttribute('aria-haspopup','dialog');
    music.append(el('strong','楽譜の設定・見本'),el('small',WinterSample.trial?'このブラウザの接続先と練習用の見本':'楽譜・音源の追加と接続先の変更'));
    panel.lastElementChild.append(music);
  }
  function switchMonth(next) {
    if (next === monthId) return false;
    if (hasChanges()) { message('月を切り替える前に変更を保存してください。破棄する場合は再読み込みしてください。', true); return false; }
    selectedPlan = null; planFilter = 'すべて'; pastOpen = false; monthId = next; deadlineDraft = undefined; render(); return true;
  }
  function renderDeadline() {
    const card = el('section', undefined, 'card');
    $('panel').append(card);
    card.append(el('h2', monthName() + 'の締切設定'));
    const month = currentMonth();
    if (!month) {
      card.append(el('p', 'この月に予定を追加すると、出欠の締切を設定できます。'), button('予定・当番へ', showPlanList));
      return;
    }
    const saved = month['保護者入力締切'] || '';
    if (!deadlineDraft) deadlineDraft = { parentDeadline: saved, teacherDeadline: month['先生入力締切'] || '' };
    card.append(field('保護者入力締切（任意）', deadlineDraft.parentDeadline, value => {
      deadlineDraft.parentDeadline = value; monthDirty = value !== saved; updateSaveState();
    }, 'date'), el('p', '空欄のまま保存すると締切を設けません。', 'muted'));
  }
  function openMonthPicker() {
    const dialog = el('dialog', undefined, 'session-add-dialog');
    dialog.setAttribute('aria-label', '年月を選択');
    let year = Number(monthId.slice(0, 4));
    const draw = () => {
      const row = el('div', undefined, 'agenda-nav');
      const prev = button('‹', () => { year--; draw(); });
      const next = button('›', () => { year++; draw(); });
      prev.disabled = year <= 2000; next.disabled = year >= 2099;
      prev.setAttribute('aria-label', '前年'); next.setAttribute('aria-label', '翌年');
      row.append(prev, el('strong', year + '年'), next);
      const months = el('div', undefined, 'months');
      for (let i = 1; i <= 12; i++) {
        const key = year + '-' + String(i).padStart(2, '0');
        months.append(button(i + '月', () => { dialog.close(); switchMonth(key); }, key === monthId));
      }
      dialog.replaceChildren(row, months, button('キャンセル', () => dialog.close()));
    };
    draw(); dialog.addEventListener('close', () => dialog.remove(), {once:true});
    document.body.append(dialog); dialog.showModal();
  }
  function requireMonth() {
    if (currentMonth()) return true;
    $('panel').append(el('p', '「予定・当番」で対象月を作成してください。')); return false;
  }
  function editSession(s, view = 'attendance') {
    planView = view;
    editSections.clear();
    if (newSessionIds.has(s['予定ID'])) editSections.add('time');
    selectedPlan = s['予定ID']; tab = 'plan'; render();
    $('back-to-plan').focus(); $('panel').scrollIntoView();
  }
  function openEventSchedule(s) {
    if (!data.sessions.some(session => session['予定ID'] === s['予定ID'] && session['種別'] === '本番' && monthKey(session['月ID']) === monthKey(monthId))) { message('この月の本番予定を選んでください。', true); return; }
    showDirectory = false;
    directoryReturn = tab === 'event';
    selectedPlan = s['予定ID']; selectedEvents.set(monthId, s['予定ID']); eventViews.set(s['予定ID'], 'day'); selectedTimelineItems.delete(s['予定ID']); tab = 'event'; render();
    $('event-back').focus(); $('panel').scrollIntoView({ block: 'start' });
  }
  function createSession(draft, candidates, practicePlace) {
    const collectionPlace = draft.type === '通常練習' ? candidates.find(place => place['名称'] === '平沼小川側の門') : undefined;
    const session = { ...BandPracticePlan.defaults('all'), '予定ID': `S${crypto.randomUUID()}`, '月ID': monthId, '日付': draft.date, '種別': draft.type, '実施有無_am': '実施', staffing_am: '未定', '担当先生ID_am': '', '実施有無_pm': 'なし', staffing_pm: '', '担当先生ID_pm': '', '場所ID': draft.type === '通常練習' ? practicePlace?.['場所ID'] || '' : candidates[0]?.['場所ID'] || '', '集合場所ID': collectionPlace?.['場所ID'] || '', '確定状態': '下書き', '備考': '' };
    if (draft.type !== '本番') {
      BandPracticePlan.apply(session, draft.mode);
      for (const slot of ['am', 'pm']) session[`staffing_${slot}`] = session[`実施有無_${slot}`] === 'なし' ? '' : '未定';
    } else timeFields.forEach(key => { session[key] = ''; });
    return session;
  }
  function stageSessions(rows) {
    if (!currentMonth()) { data.months.push({ '月ID': monthId, '状態': '下書き', '先生入力締切': '', '保護者入力締切': deadlineDraft?.parentDeadline || '' }); newMonthIds.add(monthId); }
    for (const session of rows) {
      data.sessions.push(session);
      newSessionIds.add(session['予定ID']);
      dirty.sessions.add(session['予定ID']);
    }
    updateSaveState();
  }
  function openSaturdayPicker() {
    const [year, month] = monthId.split('-').map(Number);
    const taken = new Set(sessions().map(row => row['日付']));
    const dates = [];
    for (let day = 1; day <= new Date(year, month, 0).getDate(); day++) {
      if (new Date(year, month - 1, day).getDay() === 6) dates.push(monthId + '-' + String(day).padStart(2, '0'));
    }
    const dialog = el('dialog', undefined, 'session-add-dialog saturday-picker');
    dialog.setAttribute('aria-label', '月間一括作成');
    dialog.append(el('h2', monthName() + 'の土曜練習'), el('p', '追加する日を選んでください。予定のある日は除きます。', 'muted'));
    const choices = el('div', undefined, 'saturday-days');
    const selected = new Set(dates.filter(date => !taken.has(date) && date >= localDateKey()));
    const add = button('', () => {
      const rows = dates.filter(date => selected.has(date)).map(date => {
        const row = createSession({date, type:'通常練習', mode:'all'}, places, place);
        return Object.assign(row, times());
      });
      if (!rows.length) return;
      stageSessions(rows);
      pastOpen = rows.some(row => row['日付'] < localDateKey());
      planFilter = 'すべて'; dialog.close(); render();
      showResult(rows.length + '件を追加しました。内容を確認して「下書きを保存」を押してください。');
    }, undefined, 'primary');
    const refresh = () => { add.disabled = !selected.size; add.textContent = selected.size + '件を追加'; };
    for (const date of dates) {
      const exists = taken.has(date);
      const label = check(dayLabel(date) + (exists ? '　登録済み' : ''), selected.has(date), value => {
        if (value) selected.add(date); else selected.delete(date);
        refresh();
      });
      label.querySelector('input').disabled = exists;
      choices.append(label);
    }
    dialog.append(choices);
    const places = data.masters.places.filter(placeIsActive);
    const place = defaultPracticePlace(places);
    const prior = new Date(year, month - 2, 1);
    const priorKey = prior.getFullYear() + '-' + String(prior.getMonth()+1).padStart(2,'0');
    const previous = data.sessions.filter(row => monthKey(row['月ID']) === priorKey &&
      row['種別'] === '通常練習' && BandPracticePlan.mode(row) === 'all' && timeFields.every(k => row[k]))
      .sort((a,b) => b['日付'].localeCompare(a['日付']))[0];
    let copy = Boolean(previous);
    const times = () => copy ? Object.fromEntries(timeFields.map(k => [k, previous[k]])) : BandPracticePlan.defaults('all');
    const preview = el('p', undefined, 'time-preview');
    const showTimes = () => {
      const t = times();
      preview.textContent = '集合 ' + t['集合'] + '　解散 ' + t['解散'] + '\n練習 ' + t['開始'] + '〜' + t['終了'] +
        '\n' + (place ? '練習場所　' + place['名称'] : '追加後に各日の練習場所を選んでください。');
    };
    if (dates.every(date => taken.has(date))) dialog.append(el('p','この月の土曜日はすべて登録済みです。'));
    else {
      if (previous) dialog.append(check(dayLabel(previous['日付']) + 'の練習時刻を引き継ぐ', copy, value => { copy = value; showTimes(); }));
      showTimes(); dialog.append(preview);
    }
    refresh();
    const actions = el('div', undefined, 'session-actions');
    actions.append(button('キャンセル', () => dialog.close()), add); dialog.append(actions);
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    document.body.append(dialog); dialog.showModal();
  }
  function defaultPracticePlace(candidates) {
    return candidates.find(place => place['名称'] === '平沼小音楽室') ||
      (candidates.length === 1 && candidates[0]['名称'] === '平沼小学校' ? candidates[0] : undefined);
  }
  const sessionTypes = ['通常練習', '本番', 'その他'].map(type => [type, type]);
  // Keep numeric entry separate from the HH:mm values used for drafts and publishing.
  function sessionTime(label, value, change, last) {
    const wrap = el('label',label);
    const input = el('input',undefined,'session-clock');
    const error = el('small','','error');
    let committed = value || '';
    let current = committed;
    function apply(next) {
      if (next === current) return;
      current = next;
      change(next);
    }
    input.type = 'text';
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
    input.enterKeyHint = last ? 'done' : 'next';
    input.placeholder = '未定';
    input.value = committed;
    error.setAttribute('role','alert');
    error.hidden = true;
    function parse() {
      const raw = input.value.normalize('NFKC').trim();
      if (!raw) return '';
      const parts = raw.match(/^(\d{1,2}):?(\d{2})$/);
      if (!parts || Number(parts[1])>23 || Number(parts[2])>59) return null;
      return parts[1].padStart(2,'0')+':'+parts[2];
    }
    function validate(show) {
      const invalid = parse()===null;
      const note = '0:00〜23:59 の時刻を入力してください（例 930）。';
      input.setCustomValidity(invalid ? note : '');
      error.hidden = !invalid || !show;
      error.textContent = error.hidden ? '' : note;
      input.setAttribute('aria-invalid',String(!error.hidden));
      return !invalid;
    }
    function commit() {
      if (!validate(true)) return false;
      const next = parse();
      input.value = next;
      committed = next;
      apply(next);
      return true;
    }
    input.addEventListener('focus',()=>{
      if (input.value) requestAnimationFrame(()=>{ if (document.activeElement===input) input.select(); });
    });
    input.addEventListener('input',()=>{
      validate(false);
      // Reflect complete values before the save button is tapped, even on touch devices.
      apply(parse() ?? committed);
    });
    input.addEventListener('blur',commit);
    input.addEventListener('keydown',e=>{
      if (e.key!=='Enter' || e.isComposing) return;
      e.preventDefault();
      if (!commit()) return;
      const clocks = [...wrap.parentElement.querySelectorAll('.session-clock')];
      const next = clocks[clocks.indexOf(input)+1];
      if (next) next.focus(); else input.blur();
    });
    wrap.append(input,error);
    return wrap;
  }
  // A blank native date field may open on the phone's current month.
  // Session dates must belong to the month being edited, even across New Year.
  function sessionDate(label, value, change) {
    const wrap = el('div', undefined, 'session-date');
    const month = monthKey(value) || monthId;
    const [year, number] = month.split('-').map(Number);
    const title = year + '年' + number + '月';
    const trigger = button('', open);
    trigger.setAttribute('aria-haspopup', 'dialog');
    function display() {
      trigger.textContent = value ? year + '/' + dayLabel(value) : title + 'の日付を選択';
      trigger.setAttribute('aria-label', label + '　' + trigger.textContent);
    }
    function open() {
      const dialog = el('dialog', undefined, 'day-picker');
      dialog.setAttribute('aria-label', title + 'の日付を選択');
      const grid = el('div', undefined, 'day-grid');
      for (const day of '日月火水木金土') grid.append(el('span',day));
      const first = new Date(year, number - 1, 1).getDay();
      const last = new Date(year, number, 0).getDate();
      const today = localDateKey();
      for (let i=0; i<first; i++) grid.append(el('span'));
      for (let day=1; day<=last; day++) {
        const date = month + '-' + String(day).padStart(2,'0');
        const option = button(String(day), () => {
          dialog.close();
          if (date === value) return;
          value = date; display(); change(date);
        }, date === value);
        option.setAttribute('aria-label', dayLabel(date));
        if (date === today) option.setAttribute('aria-current', 'date');
        if (date === value) option.autofocus = true;
        grid.append(option);
      }
      dialog.append(el('h2', title), grid, button('キャンセル', () => dialog.close()));
      dialog.addEventListener('close', () => dialog.remove(), {once:true});
      document.body.append(dialog); dialog.showModal();
    }
    display();
    wrap.append(el('span',label), trigger);
    return wrap;
  }
  function openSessionAdd() {
    if (sessionAddDraft || document.querySelector('.session-add-dialog')) return;
    const draft = { date: '', type: '通常練習', mode: 'all' }; sessionAddDraft = draft;
    const candidates = data.masters.places.filter(placeIsActive);
    const practicePlace = defaultPracticePlace(candidates);
    const dialog = el('dialog', undefined, 'session-add-dialog'); dialog.setAttribute('aria-label', '日程を追加');
    dialog.append(el('h2', monthName() + 'に日程を追加'));
    const dateField = sessionDate('日付（必須）', '', value => { draft.date = value; error.textContent = ''; });
    const dateInput = dateField.querySelector('button');
    dialog.append(dateField, el('h3', '予定の種別'));
    const modeSection = el('section', undefined, 'session-add-mode'), preview = el('p', undefined, 'muted');
    const updatePreview = () => { modeSection.hidden = draft.type === '本番'; const times = BandPracticePlan.defaults(draft.mode); preview.textContent = draft.type === '本番' ? '時刻は「本番」から後で入力できます。' : draft.mode === 'off' ? '休みとして追加します。再開時のために標準時刻を保持します。' : `集合 ${times['集合']}　解散 ${times['解散']}\n練習 ${times['開始']}〜${times['終了']}`;
      if (draft.type === '通常練習') preview.textContent += '\n' + (practicePlace ? '練習場所　' + practicePlace['名称'] : '追加後に練習場所を選んでください。');
    };
    dialog.append(pills(sessionTypes, draft.type, value => { draft.type = value; updatePreview(); }, '追加する予定の種別'));
    modeSection.append(el('h3', '練習する時間帯'), pills([['am', '午前のみ'], ['pm', '午後のみ'], ['all', '1日'], ['off', '休み']], draft.mode, value => { draft.mode = value; updatePreview(); }, '追加する練習の時間帯')); preview.classList.add('time-preview'); dialog.append(modeSection, preview, el('p', '追加後に内容を確認し、下書きを保存してください。', 'muted')); updatePreview();
    const error = el('p', '', 'error'); error.setAttribute('role', 'alert'); dialog.append(error);
    let committed = false;
    const add = button('追加する', () => {
      if (committed || sessionAddDraft !== draft) return;
      const parts = draft.date.split('-').map(Number), parsed = new Date(parts[0], parts[1] - 1, parts[2]);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || monthKey(draft.date) !== monthId || parsed.getFullYear() !== parts[0] || parsed.getMonth() + 1 !== parts[1] || parsed.getDate() !== parts[2]) { error.textContent = `${monthId}内の日付を選んでください。`; dateInput.focus(); return; }
      const session = createSession(draft, candidates, practicePlace);
      planFilter = 'すべて'; pastOpen = draft.date < localDateKey();
      committed = true; sessionAddDraft = null; dialog.close();
      stageSessions([session]); editSession(session, 'edit');
      message(`${session['日付']}を追加しました。まだ未保存です。「下書きを保存」で保存できます。`);
    }, undefined, 'primary');
    const cancel = button('キャンセル', () => dialog.close()); const actions = el('div', undefined, 'session-actions'); actions.append(cancel, add); dialog.append(actions);
    dialog.addEventListener('close', () => { if (sessionAddDraft === draft) sessionAddDraft = null; dialog.remove(); updateSaveState(); }, { once: true });
    document.body.append(dialog); dialog.showModal(); dateInput.focus({preventScroll:true}); dialog.scrollTop = 0;
  }
  function discardSessionDraft(sessionId) {
    const keys = { sessions: row => row['予定ID'], selfPractice: row => row['予定ID'], dutyAssignments: dutyKey, teacherAvailability: availabilityKey, events: eventKey, timelineItems: timelineKey, layouts: row => row.id };
    for (const [collection, key] of Object.entries(keys)) {
      data[collection] = (data[collection] || []).filter(row => { if ((row['予定ID'] || row.sessionId) !== sessionId) return true; dirty[collection].delete(key(row)); return false; });
    }
    dirty.sessions.delete(sessionId); newSessionIds.delete(sessionId); savedSessions.delete(sessionId); selectedPlan = null; proxyEditing.delete(sessionId); protectedTimes.delete(sessionId); practiceNotices.delete(sessionId);
    for (const slot of ['am', 'pm']) practiceSlotDrafts.delete(`${sessionId}-${slot}`);
    for (const collection of ['attendance', 'dutyOffers']) data[collection] = (data[collection] || []).filter(row => row['予定ID'] !== sessionId);
    if (data.shared) {
      for (const collection of ['sessions', 'selfPractice', 'dutyAssignments', 'events', 'timelineItems', 'layouts']) if (Array.isArray(data.shared[collection])) data.shared[collection] = data.shared[collection].filter(row => (row['予定ID'] || row.sessionId) !== sessionId);
      if (data.shared.attendanceCounts) delete data.shared.attendanceCounts[sessionId];
    }
    if (newMonthIds.has(monthId) && !sessions().length) { newMonthIds.delete(monthId); data.months = data.months.filter(month => monthKey(month['月ID']) !== monthId); monthDirty = false; }
  }
  function sessionRemoveButton(s) {
    const fresh = newSessionIds.has(s['予定ID']);
    return button(fresh ? '追加を取り消す' : 'この日程を削除', async () => {
      const fresh = newSessionIds.has(s['予定ID']);
      if (busy || !data.sessions.some(row => row['予定ID'] === s['予定ID'])) return;
      const saved = savedSessions.get(s['予定ID']), original = saved && saved['日付'] !== s['日付'] ? `（保存済みの日付：${saved['日付']}）` : '';
      const target = `${s['日付']}・${s['種別']} ${s['開始'] || ''}${s['終了'] ? `–${s['終了']}` : ''}${original}`;
      const lines = fresh ? ['この日程の未保存の入力だけを破棄します。'] :
        ['確認後すぐに予定と回答対象から外れます。保存や再公開は不要です。',
          sharedNow(s) ? '公開中の共有日程からもすぐに消えます。' : 'この操作は画面から元に戻せません。',
          'この日程に関する未保存の変更も破棄します。'];
      lines.push('ほかの日程の変更は残ります。');
      if (!await askAction(fresh ? '追加を取り消しますか？' : 'この日程を削除しますか？', lines,
        [target + (s['種別'] === '本番' ? ' ' + eventTitle(s) : '')], fresh ? '追加を取り消す' : '今すぐ削除',true)) return;
      const finish = () => {
        discardSessionDraft(s['予定ID']); render();
        showResult(target + (fresh ? ' の追加を取り消しました。' : ' を削除しました。再公開は不要です。'));
      };
      if (fresh) { message(''); finish(); return; }
      return run(async () => { await api.request('admin_delete_session', { sessionId: s['予定ID'] }); finish(); }, '');
    }, undefined, 'danger');
  }
  function localDateKey() {
    const now = new Date();
    return [now.getFullYear(), String(now.getMonth()+1).padStart(2,'0'), String(now.getDate()).padStart(2,'0')].join('-');
  }
  function dayLabel(date) {
    if (!date) return '日付未定';
    return MonthView.date(date).label;
  }
  function showPlanList() {
    const previous = selectedPlan;
    selectedPlan = null; tab = 'plan'; render();
    const row = previous && $('plan-' + previous);
    if (row?.closest('.month-row')) row.closest('.month-row').open=true;
    if (row && row.getClientRects().length) { row.focus(); row.scrollIntoView({block:'nearest'}); }
    else $('panel').scrollIntoView();
  }
  function agendaInfo(s) {
    const open = slots(s).filter(([slot]) => s['実施有無_' + slot] !== 'なし');
    const issues = [];
    if (open.length) {
      if (!s['集合'] || !s['解散']) issues.push('集合・解散を確認');
      if (open.some(([slot]) => ['担当未定','未定'].includes(teacherSummary(s,slot)))) issues.push('先生未定');
      if (missingFor(s).some(x => x !== '当番2名以上')) issues.push('公開条件を確認');
    }
    const stats = participationSummary(s, data);
    const gaps = stats.periods.filter(p => !p.assigned.length);
    if (gaps.length) issues.push((gaps.length === open.length ? '' : gaps[0].label) + '当番未割当');
    if (stats.shortage) issues.push('自主練 あと' + stats.shortage + '名');
    const pending = stats.periods.some(p => p.pending.length) || stats.shifts.some(p => p.pending.length);
    return {s, open, issues, stats, pending};
  }
  function participationGrid(stats) {
    const grid = el('span',undefined,'participation-grid');
    for (const label of ['時間帯','出席','欠席','未回答','当番割当']) grid.append(el('span',label,'stat-label'));
    for (const p of stats.periods) {
      grid.append(el('span',p.label), el('span',p.present.length + '名'), el('span',p.absent.length + '名'),
        el('span',p.pending.length + '名',p.pending.length ? 'agenda-alert' : ''),
        el('span',p.assigned.length ? p.assigned.length + '名' : '未割当',p.assigned.length ? '' : 'agenda-alert'));
    }
    return grid;
  }
  function participationDetail(s) {
    const box = el('section',undefined,'participation-detail');
    const stats = participationSummary(s,data);
    if (!stats.periods.length) { box.append(el('p','この日は回答不要です。')); return box; }
    box.append(participationGrid(stats));
    if (stats.self) box.append(el('p','自主練の当番（日ごとに2名以上）　' + stats.dayCount + '名割当済み' +
      (stats.shortage ? '・あと' + stats.shortage + '名' : ''),stats.shortage ? 'agenda-alert' : 'success'));
    const pending = el('details');
    const missing = [];
    for (const period of stats.periods) if (period.pending.length) missing.push(period.label + 'の出欠（' + period.pending.length + '名）　' + period.pending.join('、'));
    for (const shift of stats.shifts) if (shift.pending.length) missing.push(shift.label + 'の当番可否（' + shift.pending.length + '家庭）　' + shift.pending.join('、'));
    if (missing.length) {
      pending.append(el('summary','未回答の子ども・家庭を確認'));
      for (const text of missing) pending.append(el('p',text));
      box.append(pending);
    } else box.append(el('p','出欠・当番可否は全員回答済み','success'));
    if (stats.shifts.some(shift => shift.pending.length)) {
      pending.append(el('p','時間帯の指定がない以前の当番回答は、未回答に含みます。','muted'));
    }
    return box;
  }
  function missingFamilies() {
    const families=new Map();
    if (!data?.shared) return families;
    const now=new Date(Date.now()+32400000).toISOString();
    const days=new Map(data.shared.sessions.map(s=>[s['予定ID'],s]));
    for (const saved of savedSessions.values()) {
      const s=days.get(saved['予定ID'])||saved;
      const date=s['日付'];
      if (s['月ID']!==monthId || date<now.slice(0,10)) continue;
      if (date===now.slice(0,10) && /^\d{2}:\d{2}$/.test(s.解散) && now.slice(11,16)>=s.解散) continue;
      participationSummary(s,data,(id,name,part)=>{
        if (!families.has(id)) families.set(id,{name:name||'家庭名未設定',days:new Map()});
        const dates=families.get(id).days;
        if (!dates.has(date)) dates.set(date,new Set());
        dates.get(date).add(part);
      });
    }
    return families;
  }
  window.WinterSample.badgeCount=()=>missingFamilies().size;
  function renderPlan() {
    const panel = $('panel'), list = sessions();
    const selected = list.find(s => s['予定ID'] === selectedPlan);
    if (selected) {
      const back = button('‹ 本番一覧', showEventList);
      back.id = 'back-to-plan';
      panel.append(back, planCard(selected));
      return;
    }
    selectedPlan = null;
    const nav = el('div', undefined, 'agenda-nav');
    const shift = delta => {
      const m = new Date(Number(monthId.slice(0,4)), Number(monthId.slice(5))-1+delta, 1);
      if (m.getFullYear() >= 2000 && m.getFullYear() <= 2099)
        switchMonth(m.getFullYear() + '-' + String(m.getMonth()+1).padStart(2,'0'));
    };
    nav.append(button('‹', () => shift(-1)), button(monthName(), openMonthPicker, undefined, 'month-picker'), button('›', () => shift(1)));
    nav.firstChild.setAttribute('aria-label','前月'); nav.lastChild.setAttribute('aria-label','翌月');
    panel.append(nav);
    const create = el('div', undefined, 'agenda-create');
    create.append(button('＋ 日程を追加', openSessionAdd, undefined, 'primary'), button('月間一括作成', openSaturdayPicker));
    panel.append(create,repeatButton());
    if (!list.length) { panel.append(el('p','この月の予定はまだありません。土曜練習は「月間一括作成」でまとめて追加できます。','muted')); return; }
    const filters = ['すべて','練習','本番','要確認'];
    const bar = pills(filters.map(f => [f,f]), planFilter, f => {
      planFilter = f; render(); $('panel').querySelector('[aria-pressed=true]').focus({preventScroll:true});
    }, '予定の絞り込み');
    bar.className = 'agenda-filters'; panel.append(bar);
    const todayKey = localDateKey();
    const rows = list.map(agendaInfo).filter(({s,issues,pending}) => planFilter === 'すべて' ||
      (planFilter === '練習' && ['自主練','通常練習'].includes(s['種別'])) ||
      (planFilter === '本番' && s['種別'] === '本番') || (planFilter === '要確認' && (issues.length || pending)));
    if (!rows.length) panel.append(el('p','該当する予定はありません。'));
    for (const info of rows) {
      const {s,open,pending}=info;
      const needs=pending && s['日付']>=todayKey;
      const label=!open.length?'休み':needs?'未回答あり':s['日付']<todayKey?'終了':'回答済';
      panel.append(MonthView.fold(s,agendaRow(info,todayKey),label,needs,s['確定状態']!=='公開'?'下書き':''));
    }
    panel.append(data.shared ? MonthView.reminder(missingFamilies(),monthId,currentMonth()?.['保護者入力締切']) : missingStatus());
  }
  function agendaRow({s,open,issues,stats}, todayKey) {
    const id = s['予定ID'], type = s['種別'], event = type === '本番';
    const row = button('', () => event ? openEventSchedule(s) : editSession(s), undefined, 'agenda-row');
    row.id = 'plan-' + id; row.dataset.kind = type;
    const head = el('span',undefined,'agenda-head');
    head.append(el('strong',dayLabel(s['日付'])), el('span',type,'agenda-kind'));
    if (s['日付'] === todayKey) head.append(el('span','今日','agenda-today'));
    head.append(stateBadge(s));
    head.append(el('span','›','agenda-arrow')); row.append(head);
    if (event) row.append(el('strong',eventTitle(s)));
    if (!open.length) { row.append(el('span',event ? '中止' : '休み')); return row; }
    const venue = event && data.events.find(e => e['予定ID'] === id)?.['会場'];
    const time = s['開始'] || s['終了'] ? (s['開始'] || '未定') + '–' + (s['終了'] || '未定') : '時刻未定';
    const main = el('span',undefined,'agenda-main');
    main.append(el('strong',time),el('span',venue || (event ? '会場未定' : (s['場所ID'] ? placeName(s['場所ID']) : '場所未設定'))));
    row.append(main);
    const meeting = event ? s['場所ID'] : s['集合場所ID'];
    row.append(el('span','集合 ' + (s['集合'] || '未定') + '　解散 ' + (s['解散'] || '未定') + (meeting ? '　集合場所 ' + placeName(meeting) : ''),'agenda-sub'));
    row.append(participationGrid(stats));
    const unanswered = stats.shifts.filter(x => x.pending.length);
    if (unanswered.length) row.append(el('span','当番可否 未回答　' + unanswered.map(x => x.label + x.pending.length + '家庭').join(' / '),'agenda-sub'));
    const alerts = issues.filter(x => !x.endsWith('当番未割当'));
    if (alerts.length) row.append(el('span',alerts.join('・'),'agenda-alert agenda-sub'));
    return row;
  }
  function planCard(s) {
    const card = el('article', undefined, 'card plan-card');
    const head = el('div', undefined, 'plan-title');
    head.append(el('h2', sessionLabel(s)), stateBadge(s));
    const views = pills([['attendance','出欠'], ['duty','当番'], ['edit','日程・先生']], planView, view => {
      if (planView === view) return false;
      planView = view; render();
      $('panel').querySelector('.plan-views [aria-pressed=true]').focus({preventScroll:true});
    }, '予定の詳細');
    views.className = 'agenda-filters plan-views';
    card.append(head, views);
    PracticeMusic.dayLink(card,s);
    if (planView === 'edit') {
      card.append(sessionCard(s));
      if (newSessionIds.has(s['予定ID'])) card.append(sessionRemoveButton(s));
      else {
        const remove = el('details', undefined, 'plan-fold plan-delete');
        remove.append(el('summary','日程の削除'), el('p','確認後すぐに共有日程と回答対象から外れます。','muted'), sessionRemoveButton(s));
        card.append(remove);
      }
    } else if (planView === 'duty') {
      card.append(dutyCard(s, true));
    } else {
      const open = slots(s).filter(([key]) => s['実施有無_' + key] !== 'なし');
      if (open.length) {
        const event = s['種別'] === '本番';
        const venue = event ? data.events.find(e => e['予定ID'] === s['予定ID'])?.['会場'] : placeName(s['場所ID']);
        card.append(el('p', (s['開始'] || '未定') + '〜' + (s['終了'] || '未定') + '　' + (venue || '会場未定'), 'plan-meta'));
        const teachers = open.map(([slot]) => teacherSummary(s,slot));
        const summary = new Set(teachers).size === 1 ? teachers[0] : open.map(([,label],i) => label + ' ' + teachers[i]).join('　');
        card.append(el('p',summary.startsWith('先生参加') ? summary : '先生　' + summary,'plan-meta'));
      }
      const report = participationDetail(s);
      if (open.length) report.append(memberDetails(s, data.attendance.filter(a => a['予定ID'] === s['予定ID'])));
      card.append(report);
      const notes = familyNotes(s);
      if (notes) card.append(notes);
      if (s['種別'] === '本番') {
        const day = el('details',undefined,'plan-fold');
        day.append(el('summary','当日の流れ'));
        BandShared.renderDaySchedule(day, s, data.timelineItems, data.masters.places);
        card.append(day);
      }
    }
    return card;
  }
  function memberDetails(s, attendance) {
    const details = document.createElement('details'); details.className = 'member-details';
    details.append(Object.assign(document.createElement('summary'), { textContent: '全員の出欠を見る' }));
    const table = el('table'); const head = el('tr'); const open = slots(s).filter(([key]) => s['実施有無_' + key] !== 'なし'); ['子ども',...open.map(([,label]) => label)].forEach(label => head.append(el('th', label))); const thead = el('thead'); thead.append(head); table.append(thead);
    const body = el('tbody');
    sortedMembers().forEach(member => {
      const row = attendance.find(a => a['子どもID'] === member['子どもID']) || {};
      const tr = el('tr'); tr.append(el('td', member['氏名'])); for (const [key] of open) tr.append(memberStatus(row[key === 'am' ? '午前' : '午後'])); body.append(tr);
    });
    table.append(body); details.append(table); return details;
  }
  function memberStatus(value) {
    const cell = el('td');
    if (bool(value)) { cell.textContent = '○ 参加'; cell.className = 'status-ok'; }
    else if ([false,'false','×',0,'0'].includes(value)) { cell.textContent = '× 不参加'; cell.className = 'status-no'; }
    else { cell.textContent = '未回答'; cell.className = 'status-blank'; }
    return cell;
  }
  function teacherSummary(s, slot) {
    if ((s[`実施有無_${slot}`] || '実施') === 'なし') return '練習なし';
    if (s['種別'] === '本番' && s.staffing_am !== '先生あり') return '先生参加：未定／不在';
    const staffing = s[`staffing_${slot}`] || '先生あり'; if (staffing !== '先生あり') return staffing;
    const names = teacherIds(s[`担当先生ID_${slot}`]).map(id => data.masters.teachers.find(t => t['先生ID'] === id)?.['氏名']).filter(Boolean);
    return names.join('、') || '担当未定';
  }
  function dutySummary(s, label) {
    const valid = new Set(active('guardians').map(g => g['保護者ID']));
    const names = data.dutyAssignments.filter(d => {
      if (d['予定ID'] !== s['予定ID'] || !d['保護者ID'] || !valid.has(d['保護者ID'])) return false;
      if (s['種別'] === '本番') return true;
      const division = String(d['区分'] || ''); return division.startsWith(`${label}-`) || (!division.startsWith('午前-') && !division.startsWith('午後-') && label === '午前');
    }).map(d => dutyGuardianName(data.masters.guardians.find(g => g['保護者ID'] === d['保護者ID']),data.masters)).filter(Boolean);
    return names.join('、') || '未設定';
  }
  function slots(s) { return s['種別'] === '本番' ? [['am', '終日']] : [['am', '午前'], ['pm', '午後']]; }
  function renderSchedule() { renderPlan(); }
  const placeIsActive = place => place['有効'] === undefined || place['有効'] === '' || bool(place['有効']);
  const placeName = id => data.masters.places.find(place => place['場所ID'] === id)?.['名称'] || '未設定';
  const practicePlaceSummary = s => `集合場所：${placeName(s['集合場所ID'])} ／ 練習場所：${placeName(s['場所ID'])}`;
  function placeOptions(currentId) {
    return data.masters.places.filter(place => placeIsActive(place) || place['場所ID'] === currentId)
      .slice().sort((a, b) => (Number(a['並び順']) || 0) - (Number(b['並び順']) || 0))
      .map(place => [place['場所ID'], `${place['名称']}${placeIsActive(place) ? '' : '（候補から非表示）'}`]);
  }
  function rememberPlace(place) {
    const index = data.masters.places.findIndex(item => item['場所ID'] === place['場所ID']);
    if (index < 0) data.masters.places.push(place); else data.masters.places[index] = place;
  }
  function hasUnsavedPlaceSelection(placeId) {
    return data.sessions.some(session => ['場所ID', '集合場所ID'].some(key => session[key] === placeId && savedSessions.get(session['予定ID'])?.[key] !== placeId)) ||
      data.timelineItems.some(item => item['有効'] !== false && item['場所ID'] === placeId && savedTimelinePlaces.get(item['項目ID']) !== placeId);
  }
  function openPlaceManager() {
    if (document.querySelector('.place-management-dialog')) return;
    const dialog = el('dialog', undefined, 'place-management-dialog'); dialog.setAttribute('aria-label', '場所の候補を管理');
    dialog.append(el('h2', '場所の候補を管理'), el('p', '不要な場所を候補から外せます。登録済みの日程や当日の流れに使われている名前は残り、いつでも候補に戻せます。', 'muted'), el('p', 'ここでの操作はすぐ保存されます。日程の未保存の変更はそのまま残ります。', 'muted'));
    const list = el('div'), status = el('p', '', 'muted'); status.setAttribute('role', 'status');
    let pending = false, closed = false;
    const close = button('閉じる', () => { if (!pending) dialog.close(); });
    const draw = () => {
      if (!data) return;
      list.replaceChildren();
      for (const visible of [true, false]) {
        const section = el('section', undefined, visible ? 'place-manager-active' : 'place-manager-hidden'); section.append(el('h3', visible ? '表示中の候補' : '非表示の候補'));
        const places = data.masters.places.filter(place => placeIsActive(place) === visible);
        if (!places.length) section.append(el('p', visible ? '表示中の候補はありません。下から戻すか、場所を追加してください。' : '非表示の候補はありません。', 'muted'));
        for (const place of places) {
          const row = el('div', undefined, 'place-manager-row'); row.dataset.placeId = place['場所ID']; row.append(el('span', place['名称']));
          const action = button(visible ? '候補から外す' : '候補に戻す', async () => {
            if (pending || busy || closed || !dialog.open) return;
            if (placeIsActive(data.masters.places.find(item => item['場所ID'] === place['場所ID']) || {}) !== visible) { draw(); return; }
            if (visible && hasUnsavedPlaceSelection(place['場所ID'])) { status.className = 'error'; status.textContent = 'この場所を選んだ未保存の日程・流れがあります。先に保存するか、別の場所へ変更してください。'; return; }
            pending = true; status.className = 'muted'; status.textContent = '保存中…'; draw();
            await run(async () => {
              try {
                const result = await api.request('admin_set_place_visibility', { placeId: place['場所ID'], visible: !visible });
                rememberPlace(result.place); render(); status.className = 'success'; status.textContent = `「${place['名称']}」を${visible ? '候補から外しました。下の一覧から戻せます。' : '候補に戻しました。'}`;
              } catch (error) { status.className = 'error'; status.textContent = error.message || '保存できませんでした。もう一度お試しください。'; throw error; }
            });
            pending = false; close.disabled = false; if (!closed) draw();
          });
          action.disabled = pending; row.append(action); section.append(row);
        }
        list.append(section);
      }
      close.disabled = pending;
    };
    dialog.append(status, list, close);
    dialog.addEventListener('cancel', event => { if (pending) event.preventDefault(); });
    dialog.addEventListener('close', () => { closed = true; dialog.remove(); });
    document.body.append(dialog); draw(); dialog.showModal(); close.focus();
  }
  function placePicker(s, redraw, key = '場所ID', heading = s['種別'] === '本番' ? '集合場所' : s['種別'] === '通常練習' ? '練習場所' : '場所') {
    const wrap = el('section', undefined, 'place-choice'); wrap.dataset.placeKey = key;
    wrap.append(el('h3', heading));
    const options = placeOptions(s[key]);
    if (key === '集合場所ID') options.unshift(['', '未設定']);
    wrap.append(pills(options, s[key] || '', value => {
      if ((s[key] || '') === value) return false;
      s[key] = value; mark('sessions', s['予定ID']); redraw();
    }, heading));
    if (!options.length) wrap.append(el('p', '表示中の候補がありません。場所を追加するか、候補の管理から戻してください。', 'muted'));
    if (s[key] && !placeIsActive(data.masters.places.find(place => place['場所ID'] === s[key]) || {})) wrap.append(el('p', 'この場所は候補から非表示です。登録済みの選択はそのまま保存できます。', 'muted'));
    const draftKey = `${s['予定ID']}|${key}`;
    const input = document.createElement('input'); input.type = 'text'; input.placeholder = '追加する場所'; input.maxLength = 80; input.value = placeAddDrafts.get(draftKey) || '';
    input.addEventListener('input', () => placeAddDrafts.set(draftKey, input.value));
    const add = button('＋他の場所を追加', () => run(async () => {
      const result = await api.request('admin_save_place', { name: input.value });
      rememberPlace(result.place); s[key] = result.place['場所ID']; placeAddDrafts.delete(draftKey); mark('sessions', s['予定ID']); render();
    }, '場所を追加しました。'));
    const row = el('div', undefined, 'row'); row.append(input, add);
    const manage = el('details', undefined, 'plan-fold');
    manage.open = Boolean(input.value || !options.length);
    manage.append(el('summary', '場所の追加・管理'), row, button('場所の候補を管理', openPlaceManager));
    wrap.append(manage);
    return wrap;
  }
  function sessionCard(s) {
    const card = el('section', undefined, 'plan-edit'); card.id = s['予定ID'];
    const set = (key, value, redraw = false) => {
      s[key] = value; mark('sessions', s['予定ID']);
      if (key === '日付') $('panel').querySelector('.plan-title h2').textContent = sessionLabel(s);
      if (redraw) card.replaceWith(sessionCard(s));
    };
    const group = (id, label, describe) => {
      const section = el('details', undefined, 'plan-fold edit-group');
      const value = el('span', describe());
      const heading = el('summary', label); heading.append(value); section.append(heading);
      section.open = editSections.has(id);
      section.addEventListener('toggle', () => {
        if (!section.isConnected) return;
        if (section.open) editSections.add(id); else editSections.delete(id);
      });
      section.addEventListener('input', () => { value.textContent = describe(); });
      card.append(section);
      return section;
    };
    const schedule = group('time', '日付・時間', () => {
      if (s['種別'] !== '本番' && BandPracticePlan.mode(s) === 'off') return '休み';
      return (s['開始'] || '未定') + '〜' + (s['終了'] || '未定');
    });
    schedule.append(sessionDate('日付', s['日付'], v => set('日付', v)));
    if (s['種別'] === '本番') schedule.append(button('本番日の流れを編集', () => openEventSchedule(s), undefined, 'primary'), el('p', '集合・解散は「当日の流れ」と共通です。本番名や細かな予定はそこで編集できます。', 'muted'));
    schedule.append(pills(sessionTypes, s['種別'] === '自主練' ? '通常練習' : s['種別'], v => {
      s['種別'] = v;
      if (v === '本番') { s.staffing_pm = ''; s['担当先生ID_pm'] = ''; }
      else if (!s.staffing_pm) s.staffing_pm = '未定';
      set('種別', v); render();
    }, '予定の種別'));
    const sessionId = s['予定ID'];
    const protectedSet = protectedTimes.get(sessionId) || new Set(); protectedTimes.set(sessionId, protectedSet);
    if (s['種別'] !== '本番') {
      const pattern = el('section', undefined, 'practice-pattern'); pattern.append(el('h3', '練習する時間帯'));
      pattern.append(pills([['am', '午前のみ'], ['pm', '午後のみ'], ['all', '1日'], ['off', '休み']], BandPracticePlan.mode(s), value => {
        if (value === BandPracticePlan.mode(s)) return;
        const previous = { am: s['実施有無_am'] !== 'なし', pm: s['実施有無_pm'] !== 'なし' };
        BandPracticePlan.apply(s, value, protectedSet);
        for (const slot of ['am', 'pm']) {
          const key = sessionId + '-' + slot, enabled = s[`実施有無_${slot}`] !== 'なし';
          if (!enabled && previous[slot]) { practiceSlotDrafts.set(key, { staffing: s[`staffing_${slot}`], teachers: s[`担当先生ID_${slot}`] }); s[`staffing_${slot}`] = ''; s[`担当先生ID_${slot}`] = ''; }
          else if (enabled && !previous[slot]) { const draft = practiceSlotDrafts.get(key); s[`staffing_${slot}`] = s['種別'] === '自主練' ? '自主練' : draft?.staffing || '未定'; s[`担当先生ID_${slot}`] = s['種別'] === '自主練' ? '' : draft?.teachers || ''; }
        }
        practiceNotices.set(sessionId, value === 'off' ? '休みにしました。入力済みの時刻は、練習を再開するときのために保持しています。' : protectedSet.size ? '入力済みの時刻は保持しました。必要なら調整するか「標準時刻を使う」を選んでください。' : '選んだ時間帯の標準時刻を入れました。必要なら調整できます。');
        mark('sessions', sessionId); render();
      }, '練習する時間帯'));
      if (practiceNotices.has(sessionId)) { const notice = el('p', practiceNotices.get(sessionId), 'muted'); notice.setAttribute('role', 'status'); pattern.append(notice); }
      schedule.append(pattern);
    }
    const timesSection = el('section', undefined, 'session-times'); timesSection.append(el('h3', s['種別'] !== '本番' && BandPracticePlan.mode(s) === 'off' ? '再開時のために保持する時刻' : '時刻を確認・調整'));
    const times = el('div', undefined, 'grid'); for (const key of timeFields) times.append(sessionTime(key, s[key], v => { protectedSet.add(key); set(key, v); }, key==='解散')); timesSection.append(el('p','数字で入力（例 930 → 09:30、1530 → 15:30）','muted'),times); if (s['種別'] === '本番') timesSection.append(el('p', '空欄は時間未定として保存します。', 'muted'), button('時刻を未定にする', () => { timeFields.forEach(key => set(key, '')); card.replaceWith(sessionCard(s)); }));
    if (s['種別'] !== '本番' && BandPracticePlan.mode(s) !== 'off') {
      const standard = BandPracticePlan.defaults(BandPracticePlan.mode(s));
      const reset = el('details',undefined,'plan-fold');
      reset.append(el('summary','標準時刻に戻す'), el('p', `標準：${standard['集合']}集合 → ${standard['開始']}開始 → ${standard['終了']}終了 → ${standard['解散']}解散`, 'muted'), button('標準時刻を使う', () => {
        if (timeFields.some(key => s[key] && s[key] !== standard[key]) && !confirm('入力済みの時刻を、この時間帯の標準時刻に置き換えますか？')) return;
        Object.assign(s, standard); protectedSet.clear(); practiceNotices.set(sessionId, '標準時刻を入れました。必要なら調整できます。'); mark('sessions', sessionId); render();
      }));
      timesSection.append(reset);
    }
    schedule.append(timesSection);
    const places = group('places', '場所', () => placeName(s['場所ID']));
    if (s['種別'] === '通常練習') places.append(placePicker(s, () => card.replaceWith(sessionCard(s)), '集合場所ID', '集合場所'));
    places.append(placePicker(s, () => card.replaceWith(sessionCard(s))));
    const staff = group('staff', s['種別'] === '本番' ? '実施状況・先生' : '先生・指導体制', () => {
      const names = slots(s).filter(([key]) => s['実施有無_' + key] !== 'なし').map(([key]) => teacherSummary(s,key));
      return [...new Set(names)].join(' ／ ') || (s['種別'] === '本番' ? '中止' : '休み');
    });
    staff.append(availabilityTable(s, () => card.replaceWith(sessionCard(s))));
    for (const [slot, label] of slots(s)) {
      if (s['種別'] !== '本番' && s[`実施有無_${slot}`] === 'なし') continue;
      const block = el('section', undefined, 'slot');
      if (s['種別'] === '本番') {
        block.append(el('h3', '本番の状態'), el('p', s['実施有無_am'] === 'なし' ? '中止' : '実施予定'));
        block.append(button(s['実施有無_am'] === 'なし' ? '実施予定に戻す' : '中止に変更', () => {
          if (!confirm(s['実施有無_am'] === 'なし' ? '実施予定に戻しますか？' : 'この本番を中止に変更しますか？')) return;
          s['実施有無_am'] = s['実施有無_am'] === 'なし' ? '実施' : 'なし'; mark('sessions', sessionId); render();
        }));
        const supplement = el('section'); supplement.append(el('h3', '先生の参加'));
        supplement.append(pills([['未定', '参加未定／不在'], ['先生あり', '参加あり']], s.staffing_am === '先生あり' ? '先生あり' : '未定', value => { s.staffing_am = value; if(value !== '先生あり') s['担当先生ID_am'] = ''; mark('sessions',sessionId); card.replaceWith(sessionCard(s)); }, '本番の先生参加'));
        if (s.staffing_am === '先生あり') supplement.append(teacherPicker(s, slot, label, () => card.replaceWith(sessionCard(s))));
        block.append(supplement); staff.append(block); continue;
      }
      block.append(el('h3', label + 'の指導体制'));
      if ((s[`実施有無_${slot}`] || '実施') === 'なし') { block.append(el('p', 'この枠は練習を実施しません。先生・保護者の入力対象外です。', 'muted')); staff.append(block); continue; }
      block.append(pills(['先生あり', '自主練', '未定'].map(v => [v, v]), s[`staffing_${slot}`] || '先生あり', v => {
        // Keep old all-day self-practice records intact until staffing actually changes.
        if (s['種別'] === '自主練' && v !== '自主練') s['種別'] = '通常練習';
        s[`staffing_${slot}`] = v; if (v !== '先生あり') s[`担当先生ID_${slot}`] = ''; mark('sessions', s['予定ID']); render();
      }, `${label}の指導体制`));
      if (s[`staffing_${slot}`] === '先生あり') block.append(teacherPicker(s, slot, label, () => card.replaceWith(sessionCard(s))));
      staff.append(block);
    }
    if (isSelfPractice(s)) {
      const missing = missingFor(s);
      const checklist = group('safety','自主練の確認', () => missingFor(s).length ? '要確認' : '設定済み');
      checklist.append(selfPracticeForm(s));
      if (missing.length) checklist.classList.add('attention');
    }
    const memo = group('note','共有する備考', () => s['備考'] ? '入力あり' : 'なし');
    memo.append(field('先生・保護者に共有する内容', s['備考'], v => set('備考', v), 'textarea'));
    return card;
  }
  function teacherPicker(s, slot, label, redraw) {
    const fieldName = `担当先生ID_${slot}`;
    const selected = teacherIds(s[fieldName]);
    const eligibleIds = new Set(data.teacherAvailability
      .filter(r => r['予定ID'] === s['予定ID'] && r['枠'] === label && r['可否'] === '○')
      .map(r => r['先生ID']));
    const teachers = active('teachers').filter(t => eligibleIds.has(t['先生ID']) || selected.includes(t['先生ID']));
    const wrap = el('div'); wrap.append(el('h3', `担当先生（${label}・○の先生から1名または2名）`));
    if (!teachers.length) { wrap.append(el('p', '○の先生がまだいません。上の可否を入力すると選べます。', 'muted')); return wrap; }
    const choices = el('div', undefined, 'pills'); choices.setAttribute('role', 'group'); choices.setAttribute('aria-label', `${label}の担当先生`);
    for (const teacher of teachers) {
      const id = teacher['先生ID']; const isSelected = selected.includes(id); const eligible = eligibleIds.has(id);
      const labelText = eligible ? teacher['氏名'] : `${teacher['氏名']}（要確認）`;
      choices.append(button(labelText, () => {
        const next = teacherIds(s[fieldName]); const index = next.indexOf(id);
        if (index >= 0) next.splice(index, 1);
        else {
          if (!eligible) { message('担当には○の先生だけを選べます。', true); return; }
          if (next.length >= 2) { message('担当先生は各枠2名まで選べます。', true); return; }
          next.push(id);
        }
        s[fieldName] = next.join(','); mark('sessions', s['予定ID']); redraw();
      }, isSelected));
    }
    wrap.append(choices, el('p', selected.length ? `${selected.length}名を選択中です。` : '担当先生を1名または2名選んでください。', selected.length ? 'muted' : 'warning'));
    return wrap;
  }
  function availabilityTable(s, redraw) {
    const wrap = el('div', undefined, 'table-wrap'); const table = el('table', undefined, 'availability');
    const editing = proxyEditing.has(s['予定ID']);
    const caption = el('caption', '先生の可否');
    caption.append(button(editing ? '完了' : '代理入力', () => {
      if (editing) proxyEditing.delete(s['予定ID']);
      else proxyEditing.add(s['予定ID']);
      redraw();
    }));
    table.append(caption);
    const availableSlots = slots(s).filter(([slot]) => (s[`実施有無_${slot}`] || '実施') !== 'なし');
    if (!availableSlots.length) return el('p', '実施する枠がないため、先生の可否はありません。', 'muted');
    const head = el('tr'); head.append(el('th', '先生')); availableSlots.forEach(([, label]) => head.append(el('th', label))); const thead = el('thead'); thead.append(head); table.append(thead);
    const body = el('tbody');
    for (const teacher of active('teachers')) {
      const tr = el('tr'); tr.append(el('th', teacher['氏名']));
      for (const [, label] of availableSlots) {
        let row = data.teacherAvailability.find(r => r['予定ID'] === s['予定ID'] && r['先生ID'] === teacher['先生ID'] && r['枠'] === label);
        const td = el('td');
        if (!editing) { td.append(el('span', row?.['可否'] || '未入力')); tr.append(td); continue; }
        const b = button(row?.['可否'] || '未入力', () => {
          const options = ['', '○', '×']; const value = options[(options.indexOf(row?.['可否'] || '') + 1) % options.length];
          if (!row) { row = { '予定ID': s['予定ID'], '先生ID': teacher['先生ID'], '枠': label }; data.teacherAvailability.push(row); }
          row['可否'] = value; mark('teacherAvailability', availabilityKey(row)); redraw();
        }); b.setAttribute('aria-label', `${teacher['氏名']}・${label}：${row?.['可否'] || '未入力'}（押して変更）`); td.append(b); tr.append(td);
      }
      body.append(tr);
    }
    table.append(body); wrap.append(table); return wrap;
  }
  function isSelfPractice(s) { return s['種別'] !== '本番' && (s.staffing_am === '自主練' || s.staffing_pm === '自主練'); }
  function missingFor(s) {
    const conflicts = slots(s).filter(([slot]) => s['種別'] !== '本番' && s[`実施有無_${slot}`] !== 'なし' && s[`staffing_${slot}`] === '先生あり').flatMap(([slot, label]) => teacherIds(s[`担当先生ID_${slot}`]).filter(id => !data.teacherAvailability.some(row => row['先生ID'] === id && row['予定ID'] === s['予定ID'] && row['枠'] === label && row['可否'] === '○')).map(id => `${label}の担当先生：${data.masters.teachers.find(t => t['先生ID'] === id)?.['氏名'] || id}の可否が○ではありません`));
    if (!isSelfPractice(s)) return [];
    const checklist = data.selfPractice.find(r => r['予定ID'] === s['予定ID']) || {};
    const valid = new Set(active('guardians').map(g => g['保護者ID'])); const missing = [];
    const duties = new Set(data.dutyAssignments.filter(d => d['予定ID'] === s['予定ID'] && valid.has(d['保護者ID'])).map(d => d['保護者ID']));
    if (duties.size < 2) missing.push('当番2名以上');
    if (!String(checklist['緊急連絡先'] || '').trim()) missing.push('緊急連絡先'); return missing;
  }
  function missing() { return sessions().flatMap(s => missingFor(s).map(key => `${s['日付']}：${key}`)); }
  function selfPracticeForm(s) {
    let row = data.selfPractice.find(r => r['予定ID'] === s['予定ID']);
    if (!row) { row = { '予定ID': s['予定ID'] }; data.selfPractice.push(row); }
    const wrap = el('section', undefined, 'slot'); wrap.append(el('h3', '自主練チェックリスト（日単位）'));
    const status = el('p', undefined, 'status-line');
    wrap.id = 'self-check';
    const refresh = () => { const items = missingFor(s); status.textContent = items.length ? `未設定：${items.join('、')}` : '公開に必要な条件を満たしています。'; status.className = items.length ? 'warning' : 'success'; updateSaveState(); };
    const set = (key, value) => { row[key] = value; mark('selfPractice', s['予定ID']); refresh(); };
    wrap.append(el('p', '鍵は通常当番が担当します。別の人の場合は備考に記入してください。', 'muted'));
    wrap.append(field('緊急連絡先（管理者のみ表示）', row['緊急連絡先'], v => set('緊急連絡先', v)), check('施設使用申請済（確認用・公開の必須条件には含めない）', row['施設使用申請済'], v => set('施設使用申請済', v)), field('実施報告（管理者のみ表示）', row['実施報告'], v => set('実施報告', v), 'textarea'), status);
    wrap.append(button('当番を割り当てる', () => { planView = 'duty'; render(); $('panel').scrollIntoView(); })); refresh(); return wrap;
  }
  function dutyOfferLabel(guardianId,sessionId) {
    const row=data.dutyOffers.find(r=>r['保護者ID']===guardianId&&r['予定ID']===sessionId);if(!row)return '未回答';
    const label=v=>v===true||v==='true'?'可':v===false||v==='false'?'不可':'未回答';
    if([row['午前可否'],row['午後可否']].every(v=>v===undefined||v===''))return row['可否']===true||row['可否']==='true'?'可・時間帯未指定':row['可否']===false||row['可否']==='false'?'不可・時間帯未指定':'未回答';
    return `午前${label(row['午前可否'])}／午後${label(row['午後可否'])}`;
  }
  function renderDuty() {
    if (!requireMonth()) return;
    const panel = $('panel'); const summary = el('section', undefined, 'card'); summary.append(el('h2', '家庭の入力状況'));
    const table = el('table'); const head = el('tr'); for (const title of ['家庭', '回答状況', '当番可']) head.append(el('th', title)); const thead = el('thead'); thead.append(head); table.append(thead); const body = el('tbody');
    const monthSessions = sessions().filter(s => slots(s).some(([key]) => s['実施有無_'+key] !== 'なし'));
    for (const household of active('households')) {
      const members = active('members').filter(m => m['家庭ID'] === household['家庭ID']); const guardians = active('guardians').filter(g => g['家庭ID'] === household['家庭ID']); const ids = new Set(guardians.map(g => g['保護者ID']));
      let answered = 0, offered = 0; const expected = (members.length + (ids.size ? 1 : 0)) * monthSessions.length;
      for (const s of monthSessions) {
        answered += members.filter(m => data.attendance.some(a => a['予定ID'] === s['予定ID'] && a['子どもID'] === m['子どもID'] && slots(s).filter(([slot]) => s[`実施有無_${slot}`] !== 'なし').every(([slot]) => a[slot === 'am' ? '午前' : '午後'] !== '' && a[slot === 'am' ? '午前' : '午後'] !== undefined))).length;
        const labels = s['種別'] === '本番' ? ['午前','午後'] : slots(s).filter(([key]) => s['実施有無_'+key] !== 'なし').map(([,label]) => label);
        const offers = data.dutyOffers.filter(d => d['予定ID'] === s['予定ID'] && ids.has(d['保護者ID']));
        if (labels.every(label => offers.some(d => typeof d[label+'可否'] === 'boolean'))) answered++;
        if (labels.some(label => offers.some(d => bool(d[label+'可否'])))) offered++;
      }
      const tr = el('tr'); tr.append(el('td', household['家庭名']), el('td', expected === 0 ? '対象なし' : `${answered === 0 ? '未入力' : answered === expected ? '入力済' : '一部入力'} ${answered}/${expected}`), el('td', `${offered}/${monthSessions.length}日`)); body.append(tr);
    }
    table.append(body); summary.append(table, el('p', '子ども全員の出席回答と、家庭ごとの当番可否（午前・午後）がそろうと入力済です。時間帯未指定の旧回答は確認が必要です。', 'muted')); panel.append(summary);
    for (const s of monthSessions) panel.append(dutyCard(s));
  }
  function dutyResponseName(s, g) {
    if (s['種別'] === '本番' || !g) return dutyGuardianName(g,data.masters);
    return data.masters.households.find(h => h['家庭ID'] === g['家庭ID'])?.['家庭名'] || '家庭名未設定';
  }
  function familyNotes(s) {
    const attendance = data.attendance.filter(a => a['予定ID'] === s['予定ID']);
    const notes = el('details'); notes.append(el('summary', '家庭からの連絡事項（管理者のみ）'));
    for (const a of attendance.filter(a => a['連絡事項'])) { const member = data.masters.members.find(m => m['子どもID'] === a['子どもID']); notes.append(el('p', `${member?.['氏名'] || '退籍メンバー'}：${a['連絡事項']}`, 'note')); }
    for (const d of data.dutyOffers.filter(d => d['予定ID'] === s['予定ID'] && d['メモ'])) { const guardian = data.masters.guardians.find(g => g['保護者ID'] === d['保護者ID']); notes.append(el('p', `${dutyResponseName(s,guardian)}：${d['メモ']}`, 'note')); }
    if (notes.children.length === 1) return null;
    notes.className = 'plan-fold';
    notes.firstChild.textContent = '家庭からの連絡 ' + (notes.children.length - 1) + '件（管理者のみ）';
    return notes;
  }
  function dutyCard(s, embedded = false) {
    const card = el('article', undefined, embedded ? 'plan-duty' : 'card');
    if (!embedded) card.append(el('h2', s['日付']));
    const isEvent = s['種別'] === '本番';
    const counts = el('div'); card.append(counts);
    const notes = familyNotes(s);
    const people = active('guardians');
    const respondents = isEvent ? people : people.filter((g,i) => people.findIndex(p => p['家庭ID'] === g['家庭ID']) === i);
    const offerSummary = el('details');
    offerSummary.append(el('summary', isEvent ? '当番可否・保護者別' : '当番可否・家庭別'));
    for (const g of respondents) {
      offerSummary.append(el('p', dutyResponseName(s,g)+'：'+dutyOfferLabel(g['保護者ID'],s['予定ID'])));
    }
    offerSummary.className = 'plan-fold';
    offerSummary.append(el('p','時間帯の指定がない以前の回答は未回答に含みます。','muted'));
    const allRoles = [...new Set([...roles, ...data.dutyAssignments.filter(d => d['予定ID'] === s['予定ID']).map(d => d['役割'])])];
    const rolePicker = el('div');
    const shifts = slots(s).filter(([key]) => s['実施有無_' + key] !== 'なし').map(([,label]) => label);
    // 休みに変更した枠でも、既存の当番は解除できるようにする。
    const divisions = ['午前','午後'].filter(label => shifts.includes(label) || dutySummary(s,label) !== '未設定');
    let role = '当番', dutySlot = isEvent ? '午前' : shifts[0] || divisions[0];
    const renderRole = () => {
      const stats = participationSummary(s, data);
      counts.replaceChildren();
      for (const shift of stats.shifts) {
        const row = el('div', undefined, 'duty-status');
        row.append(el('strong',shift.label), el('span','候補 ' + shift.candidates.length + (isEvent ? '名' : '家庭')),
          el('span','未回答 ' + shift.pending.length + '家庭','muted'));
        if (shift.candidates.length) row.append(el('span',shift.candidates.join('、'),'candidate-names'));
        counts.append(row);
      }
      if (isEvent) counts.append(el('p','本番の当番は終日です。午前・午後の両方に対応できるか確認してください。','muted'));
      const addRole = el('div', undefined, 'row'); const roleInput = document.createElement('input'); roleInput.type = 'text'; roleInput.maxLength = 40; roleInput.placeholder = '役割を追加（例：レッスン見守り）';
      addRole.append(roleInput, button('役割を追加', () => {
        const name = roleInput.value.trim(); if (!name) return;
        if (!allRoles.includes(name)) allRoles.push(name);
        role = name; renderRole();
      }));
      const extra = el('details', undefined, 'plan-fold');
      extra.append(el('summary','別の役割を追加'), addRole);
      rolePicker.replaceChildren();
      if (allRoles.length > 1) rolePicker.append(pills(allRoles.map(r => [r, r]), role, r => { role = r; renderRole(); }, '当番の役割'));
      // Keep the original storage key while presenting one all-day event shift.
      if (!isEvent && divisions.length > 1) rolePicker.append(pills(divisions.map(label => [label,label]), dutySlot, value => { dutySlot = value; renderRole(); }, '当番の時間帯'));
      const options = people.map(g => {
        const respondent = isEvent ? g : respondents.find(p => p['家庭ID'] === g['家庭ID']);
        const label = dutyOfferLabel(respondent['保護者ID'],s['予定ID']);
        return [g['保護者ID'], dutyGuardianName(g,data.masters)+'（'+(isEvent ? '' : '家庭の回答：')+label+'）'];
      });
      const roleAssignments = data.dutyAssignments.filter(d => {
        if (d['予定ID'] !== s['予定ID'] || d['役割'] !== role || !d['保護者ID']) return false;
        if (isEvent) return true;
        const division = String(d['区分'] || '');
        return division.startsWith(`${dutySlot}-`) || (!division.startsWith('午前-') && !division.startsWith('午後-') && dutySlot === '午前');
      });
      if (shifts.includes(isEvent ? '終日' : dutySlot)) rolePicker.append(guardianSelect('担当を追加', options, '', value => {
        if (!value || roleAssignments.some(d => d['保護者ID'] === value)) return;
        const assignment = { '予定ID': s['予定ID'], '役割': role, '区分': `${dutySlot}-${crypto.randomUUID()}`, '保護者ID': value };
        data.dutyAssignments.push(assignment); mark('dutyAssignments', dutyKey(assignment)); renderRole();
      }));
      else rolePicker.append(el('p','実施しない時間帯に当番は追加できません。','muted'));
      for (const assignment of roleAssignments) {
        const guardian = data.masters.guardians.find(g => g['保護者ID'] === assignment['保護者ID']);
        const row = el('div', undefined, 'row'); row.append(el('span', dutyGuardianName(guardian,data.masters)), button('外す', () => { assignment['保護者ID'] = ''; mark('dutyAssignments', dutyKey(assignment)); renderRole(); }, undefined, 'danger')); rolePicker.append(row);
      }
      const assigned = data.dutyAssignments.filter(d => d['予定ID'] === s['予定ID'] && d['保護者ID']);
      const assignedByRole = Object.entries(assigned.reduce((result, assignment) => {
        const division = String(assignment['区分'] || '');
        const slotLabel = isEvent ? '終日' : division.startsWith('午後-') ? '午後' : division.startsWith('午前-') ? '午前' : '時間帯未設定';
        const key = `${assignment['役割']}（${slotLabel}）`;
        (result[key] ||= []).push(dutyGuardianName(data.masters.guardians.find(g => g['保護者ID'] === assignment['保護者ID']),data.masters)); return result;
      }, {}));
      if (assigned.length > roleAssignments.length) {
        const list = el('details',undefined,'plan-fold');
        list.append(el('summary','すべての割当を見る'));
        for (const [name, names] of assignedByRole) list.append(el('p',name + '　' + names.join('、')));
        rolePicker.append(list);
      }
      rolePicker.append(extra);
      if (isSelfPractice(s)) rolePicker.append(el('p', missingFor(s).length ? `自主練の不足：${missingFor(s).join('、')}` : '先生・自主練の公開条件を満たしています。', missingFor(s).length ? 'warning' : 'success'));
    };
    renderRole(); card.append(rolePicker, offerSummary);
    if (notes) card.append(notes);
    return card;
  }
  function renderRoster() {
    const panel = $('panel');
    const choices = pills([['families', '家庭'], ['teachers', '先生'], ['instruments', '楽器'], ['invites', '招待URL']], rosterTab, value => { rosterTab = value; render(); }, '名簿の種類');
    choices.className = 'agenda-filters';
    panel.append(el('h2', '名簿'), choices);
    if (rosterTab === 'families') renderFamilies(panel); else if (rosterTab === 'teachers') renderTeachers(panel); else if(rosterTab === 'instruments') renderInstruments(panel); else renderInviteUrls(panel);
  }
  function inviteUrl(page, parameter, token) {
    const url = new URL(location.href); url.pathname = url.pathname.replace(/\/app\/admin\.html$/, `/app/${page}.html`); url.search = ''; url.hash = ''; url.searchParams.set(parameter, token); return url.href;
  }
  function copyText(value) {
    if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(value);
    const input = document.createElement('textarea'); input.value = value; document.body.append(input); input.select(); document.execCommand('copy'); input.remove(); return Promise.resolve();
  }
  function renderInviteUrls(panel) {
    if (!data.invites?.teachers?.length && !data.invites?.households?.length) {
      panel.append(el('p', 'プレビューでは招待URLは発行されません。先生・保護者の画面は上部の「プレビュー設定」から確認できます。', 'card'));
      return;
    }
    const card = el('section', undefined, 'card'); card.append(el('h2', '招待URL一覧'), el('p', 'このURLを知っている人は該当画面を開けます。運営メンバー・先生・各家庭だけに送ってください。', 'warning'));
    const appendList = (title, rows, page, parameter) => {
      card.append(el('h3', title));
      if (!rows.length) { card.append(el('p', '在籍中の登録がありません。', 'muted')); return; }
      rows.sort((a, b) => String(a.name).localeCompare(String(b.name))).forEach(row => {
        const url = inviteUrl(page, parameter, row.token); const details = document.createElement('details'); details.className = 'slot'; const summary = el('summary', row.name || '名称未入力'); const body = el('div'); const input = document.createElement('input'); input.type = 'text'; input.value = url; input.readOnly = true; input.setAttribute('aria-label', `${row.name}の招待URL`);
        const copy = button('コピー', () => copyText(url).then(() => { copy.textContent = 'コピーしました'; copy.disabled = true; message(`${row.name}の招待URLをコピーしました。`); setTimeout(() => { copy.textContent = 'コピー'; copy.disabled = false; }, 1600); }).catch(() => message('コピーできませんでした。URLを長押ししてコピーしてください。', true)), undefined, 'primary');
        body.append(input, copy); details.append(summary, body); card.append(details);
      });
    };
    const invites = data.invites || {}; appendList('先生用', invites.teachers || [], 'teacher', 't'); appendList('保護者用', invites.households || [], 'parent', 'k'); panel.append(card);
  }
  function buildRosterDraft() {
    const households = active('households').sort((a, b) => String(a['家庭名']).localeCompare(String(b['家庭名'])));
    const guardians = active('guardians'), members = active('members'); const rows = [];
    households.forEach(household => {
      const familyGuardians = guardians.filter(row => row['家庭ID'] === household['家庭ID']); const familyMembers = members.filter(row => row['家庭ID'] === household['家庭ID']);
      const count = Math.max(1, familyGuardians.length, Math.ceil(familyMembers.length / 2));
      for (let index = 0; index < count; index += 1) {
        const guardian = familyGuardians[index] || {}; const child1 = familyMembers[index * 2] || {}; const child2 = familyMembers[index * 2 + 1] || {};
        rows.push({ id: crypto.randomUUID(), householdId: household['家庭ID'], householdName: household['家庭名'] || '', guardianId: guardian['保護者ID'] || '', guardianName: guardian['表示名'] || '', guardianRoles: guardian['対応可能な役割'] || '', child1Id: child1['子どもID'] || '', child1Name: child1['氏名'] || '', child1Grade: child1['学年'] || '', child1Instrument: child1['基本担当楽器'] || '', child2Id: child2['子どもID'] || '', child2Name: child2['氏名'] || '', child2Grade: child2['学年'] || '', child2Instrument: child2['基本担当楽器'] || '' });
      }
    });
    return rows;
  }
  function newRosterRow() { return { id: crypto.randomUUID(), householdId: `H-${crypto.randomUUID()}`, householdName: '', guardianId: `G-${crypto.randomUUID()}`, guardianName: '', guardianRoles: '', child1Id: '', child1Name: '', child1Grade: '', child2Id: '', child2Name: '', child2Grade: '' }; }
  const familyOpen = new Map();
  function renderFamilies(panel) {

    const editor = el('section', undefined, 'card family-add-editor'); editor.hidden = !familyAddOpen;
    editor.append(el('h2', '新しい家庭'));
    editor.append(el('p', '家庭名だけでも追加できます。保護者・子どもは後から追加できます。', 'muted'));
    const addField = (label, placeholder, type = 'text') => { const wrap = el('label', label); const input = document.createElement('input'); input.type = type; input.placeholder = placeholder; wrap.append(input); return [wrap, input]; };
    const householdField = addField('家庭名', '例：戸塚'); const guardianField = addField('保護者名（任意）', '例：戸塚（母）');
    const child1Field = addField('子ども1（任意）', '子どもの氏名'); const grade1Field = addField('学年', '例：3年');
    const child2Field = addField('子ども2（任意）', '子どもの氏名'); const grade2Field = addField('学年', '例：1年');
    [[householdField, 'householdName'], [guardianField, 'guardianName'], [child1Field, 'child1Name'], [grade1Field, 'child1Grade'], [child2Field, 'child2Name'], [grade2Field, 'child2Grade']].forEach(([field, key]) => { field[1].value = familyAddDraft[key] || ''; field[1].addEventListener('input', () => { familyAddDraft[key] = field[1].value; updateSaveState(); }); });
    const fields = el('div', undefined, 'grid'); fields.append(householdField[0], guardianField[0], child1Field[0], grade1Field[0], child2Field[0], grade2Field[0]); editor.append(fields, instrumentPicker(familyAddDraft, 'child1Instrument', updateSaveState, '子ども1の使用楽器'), instrumentPicker(familyAddDraft, 'child2Instrument', updateSaveState, '子ども2の使用楽器'));
    const error = el('p', undefined, 'error'); error.hidden = true; editor.append(error);
    const editorActions = el('div', undefined, 'row'); const cancel = button('キャンセル', () => { Object.keys(familyAddDraft).forEach(key => delete familyAddDraft[key]); familyAddOpen = false; render(); }); const submit = button('家庭を追加', () => {
      const householdName = householdField[1].value.trim(); if (!householdName) { error.textContent = '家庭名を入力してください。'; error.hidden = false; householdField[1].focus(); return; }
      const row = newRosterRow(); row.householdName = householdName; row.guardianName = guardianField[1].value.trim(); row.child1Name = child1Field[1].value.trim(); row.child1Grade = grade1Field[1].value.trim(); row.child2Name = child2Field[1].value.trim(); row.child2Grade = grade2Field[1].value.trim();
      if (row.child1Name) row.child1Id = `M-${crypto.randomUUID()}`; if (row.child2Name) row.child2Id = `M-${crypto.randomUUID()}`;
      row.child1Instrument = familyAddDraft.child1Instrument || ''; row.child2Instrument = familyAddDraft.child2Instrument || ''; rosterDraft.push(row); familyOpen.set(row.householdId, true); Object.keys(familyAddDraft).forEach(key => delete familyAddDraft[key]); familyAddOpen = false; markRoster(); render();
    }, undefined, 'primary'); editorActions.append(cancel, submit); editor.append(editorActions);
    const add = button(familyAddOpen ? '追加を閉じる' : '家庭を追加', () => { editor.hidden = !editor.hidden; familyAddOpen = !editor.hidden; add.textContent = editor.hidden ? '家庭を追加' : '追加を閉じる'; if (!editor.hidden) householdField[1].focus(); }, undefined, 'primary');
    const groups = [...new Map(rosterDraft.map(row => [row.householdId, { householdId: row.householdId, householdName: row.householdName || '', rows: [] }])).values()];
    rosterDraft.forEach(row => groups.find(group => group.householdId === row.householdId)?.rows.push(row));
    const list = el('div', undefined, 'family-roster-list');
    const textInput = (row, key, placeholder, label) => { const input = document.createElement('input'); input.value = row[key] || ''; input.placeholder = placeholder; input.setAttribute('aria-label', label || placeholder); input.addEventListener('input', () => { row[key] = input.value; markRoster(); }); return input; };
    const removePerson = (row, kind, slot) => {
      if (kind === 'guardian') { row.guardianName = ''; row.guardianRoles = ''; }
      else { row[`${slot}Id`] = ''; row[`${slot}Name`] = ''; row[`${slot}Grade`] = ''; }
      if (!row.guardianName && !row.child1Name && !row.child2Name && rosterDraft.some(item => item.householdId === row.householdId && item.id !== row.id)) rosterDraft = rosterDraft.filter(item => item.id !== row.id);
      markRoster(); render();
    };
    groups.forEach(group => {
      const card = el('details', undefined, 'card family-roster-card'); card.open = familyOpen.get(group.householdId) || false;
      const summary = el('summary'); summary.style.overflowWrap = 'anywhere'; summary.style.cursor = 'pointer';
      const updateSummary = () => { const names = group.rows.flatMap(row => [row.guardianName, row.child1Name, row.child2Name]).filter(Boolean); summary.textContent = `${group.rows[0]?.householdName || '家庭名未入力'} — ${[...new Set(names)].join('・') || 'メンバー未入力'}`; };
      updateSummary(); card.append(summary); card.addEventListener('toggle', () => { if (card.isConnected) familyOpen.set(group.householdId, card.open); });
      card.addEventListener('input', () => { familyOpen.set(group.householdId, true); updateSummary(); });
      const head = el('div', undefined, 'family-roster-head');
      const familyName = document.createElement('input'); familyName.value = group.householdName; familyName.placeholder = '家庭名'; familyName.setAttribute('aria-label', '家庭名'); familyName.addEventListener('input', () => { rosterDraft.filter(row => row.householdId === group.householdId).forEach(row => { row.householdName = familyName.value; }); markRoster(); });
      head.append(familyName, button('家庭を削除', () => confirmRemoval(group.householdName || 'この家庭', () => { rosterDraft = rosterDraft.filter(row => row.householdId !== group.householdId); markRoster(); render(); }), undefined, 'danger')); card.append(head);
      const guardians = el('section', undefined, 'family-roster-section'); guardians.append(el('h3', '保護者')); const guardianList = el('div', undefined, 'family-roster-people');
      group.rows.filter(row => row.guardianName || (!row.child1Name && !row.child2Name)).forEach(row => { const item = el('div', undefined, 'family-roster-person'); item.append(textInput(row, 'guardianName', '保護者名'), textInput(row, 'guardianRoles', '例：見守り・楽器運び', '役職・対応できること（任意）'), button('×', () => removePerson(row, 'guardian'), undefined, 'danger')); guardianList.append(item); });
      guardians.append(guardianList, button('保護者を追加', () => { const row = { ...newRosterRow(), householdId: group.householdId, householdName: familyName.value }; rosterDraft.push(row); markRoster(); render(); })); card.append(guardians);
      const children = el('section', undefined, 'family-roster-section'); children.append(el('h3', '子ども')); const childList = el('div', undefined, 'family-roster-people');
      group.rows.forEach(row => { for (const slot of ['child1', 'child2']) if (row[`${slot}Name`] || row[`${slot}Id`]) { const item = el('div', undefined, 'family-roster-person'); item.append(textInput(row, `${slot}Name`, '子どもの氏名'), textInput(row, `${slot}Grade`, '学年', '学年'), button('×', () => removePerson(row, 'child', slot), undefined, 'danger')); item.append(instrumentPicker(row, `${slot}Instrument`, () => markRoster())); childList.append(item); } });
      children.append(childList, button('子どもを追加', () => { const row = group.rows.find(item => !item.child1Name || !item.child2Name) || { ...newRosterRow(), householdId: group.householdId, householdName: familyName.value }; const slot = !row.child1Name ? 'child1' : 'child2'; row[`${slot}Id`] ||= `M-${crypto.randomUUID()}`; if (!group.rows.includes(row)) rosterDraft.push(row); markRoster(); render(); })); card.append(children); list.append(card);
    });
    const search = el('input');
    search.type = 'search'; search.placeholder = '家庭名・保護者・子どもで検索';
    search.setAttribute('aria-label', search.placeholder);
    const empty = el('p', '該当する家庭がありません。', 'muted');
    empty.hidden = groups.length > 0;
    search.addEventListener('input', () => {
      const term = search.value.trim().normalize('NFKC').toLowerCase();
      for (const card of list.children) card.hidden = !card.firstChild.textContent.normalize('NFKC').toLowerCase().includes(term);
      empty.hidden = Boolean(list.querySelector('details:not([hidden])'));
    });
    const header = el('div', undefined, 'agenda-head');
    header.append(el('strong', groups.length + '家庭'), add);
    panel.append(header, editor, search, empty, list);
  }
  function instrumentPicker(row, key, change, label = '使用楽器') {
    const wrap = el('section', undefined, 'instrument-picker'); wrap.append(el('h4', label));
    const choices = (data.instruments || []).filter(item => bool(item['有効'])).map(item => item['表示名']);
    let other = Boolean(row[key] && !choices.includes(row[key]));
    const draw = () => {
      wrap.replaceChildren(el('h4', label));
      wrap.append(pills([['', '未設定'], ...choices.map(name => [name, name]), ['__other', 'その他']], other ? '__other' : row[key] || '', value => { other = value === '__other'; row[key] = other ? '' : value; change(); draw(); }, label));
      if (other) { const input = field('その他の楽器（40文字以内）', row[key], value => { row[key] = value.trim(); change(); warning(); }); input.lastChild.maxLength = 40; wrap.append(input); }
      wrap.append(warn); warning();
    };
    const warn = el('p', '', 'warning'); const warning = () => {
      const count = rosterDraft.reduce((n, item) => n + ['child1Instrument','child2Instrument'].filter(k => item[k] && item[k] === row[key]).length, 0);
      warn.textContent = row[key] && count > (rosterDraft.includes(row) ? 1 : 0) ? '同じ楽器を使用する子どもがいます。確認のうえ、そのまま保存できます。' : '';
    }; draw(); return wrap;
  }
  function renderInstruments(panel) {
    const card = el('section', undefined, 'card'); card.append(el('h2', '使用楽器の候補'), el('p', '楽器種類と番号を合わせて登録します（例：トランペット3）。削除しても、子どもに保存された使用楽器は残ります。配置図へは自動反映しません。', 'muted'));
    let name = ''; const input = field('楽器種類＋番号', '', value => { name = value; }); input.lastChild.maxLength = 40;
    card.append(input, button('楽器を登録', () => {
      const value = name.trim(); if (!value || value.length > 40) { message('楽器名を1〜40文字で入力してください。',true); return; }
      if(data.instruments.some(item => bool(item['有効']) && item['表示名'] === value)) { message('同じ楽器が登録されています。',true); return; }
      const item = { '楽器ID': `I-${crypto.randomUUID()}`, '表示名': value, '有効': true }; data.instruments.push(item); mark('instruments',item['楽器ID']); render();
    }));
    data.instruments.filter(item => bool(item['有効'])).forEach(item => { const row = el('div',undefined,'row'); row.append(el('span',item['表示名']),button('候補から削除',()=>{ item['有効']=false;mark('instruments',item['楽器ID']);render(); }));card.append(row); });panel.append(card);
  }
  function renderTeachers(panel) {
    panel.append(el('p', '候補日入力に表示する先生です。スマホを使わない先生も、ここには登録し、可否は管理者が「予定・当番」タブで代理入力できます。', 'muted'));
    panel.append(button('先生を追加', () => { const teacher = { '先生ID': `T-${crypto.randomUUID()}`, '氏名': '', '担当楽器': '', '在籍': true }; data.masters.teachers.push(teacher); mark('teachers', rosterKeys.teachers(teacher)); render(); }, undefined, 'primary'));
    data.masters.teachers.sort((a, b) => Number(bool(b['在籍'])) - Number(bool(a['在籍'])) || String(a['氏名']).localeCompare(String(b['氏名']))).forEach(teacher => {
      const card = el('details', undefined, 'card roster-card');
      const summary = el('summary');
      const refresh = () => {
        summary.textContent = [teacher['氏名'] || '新しい先生', teacher['担当楽器'], bool(teacher['在籍']) ? '' : '在籍終了'].filter(Boolean).join('　');
      };
      refresh(); card.open = !teacher['氏名']; card.append(summary);
      for (const key of ['氏名', '担当楽器']) card.append(field(key, teacher[key], value => {
        teacher[key] = value; refresh(); mark('teachers', rosterKeys.teachers(teacher));
      }));
      card.append(button(bool(teacher['在籍']) ? '削除' : '復帰', () => { const change = () => { teacher['在籍'] = !bool(teacher['在籍']); mark('teachers', rosterKeys.teachers(teacher)); render(); }; if (bool(teacher['在籍'])) confirmRemoval(teacher['氏名'] || 'この先生', change); else change(); }, undefined, bool(teacher['在籍']) ? 'danger' : undefined)); panel.append(card);
    });
  }
  function eventSessions() { return sessions().filter(s => s['種別'] === '本番'); }
  function eventFor(session) {
    let event = data.events.find(row => row['予定ID'] === session['予定ID']);
    if (!event) { event = { '予定ID': session['予定ID'], '本番名': '', '会場': '', '衣装': '', '子どもの持ち物': '', '全体連絡': '' }; data.events.push(event); }
    return event;
  }
  const selectedEvents = new Map();
  let openDialogue=window.WinterSample?.view==='santa';
  const eventChoice=s=>s['予定ID']===window.WinterSample?.extraId
    ?sessionLabel(s).replace(' クリスマスコンサート（見本）','（見本）'):sessionLabel(s);
  // The bottom tab opens the directory. A named home card already selects a show.
  let fromHome = false;
  let showDirectory = !window.WinterSample?.view || window.WinterSample.view === 'home';
  let directoryReturn = false;
  let lastShowId = '';
  if (window.WinterSample) window.WinterSample.selectShow = id => {
    selectedEvents.set(monthId, id);
    fromHome = true;
  };

  function showEventList() {
    showDirectory = true;
    selectedPlan = null;
    render();
    const previous = Array.from($('panel').querySelectorAll('.show-open')).find(b => b.dataset.showId === lastShowId);
    (previous || $('show-list-title')).focus({preventScroll:true});
    if (previous) previous.scrollIntoView({block:'center'});
    else window.scrollTo(0,0);
  }

  function prepareShow(s, view) {
    const next = monthKey(s['月ID']);
    if (next !== monthId && !switchMonth(next)) return;
    const id = s['予定ID'];
    selectedEvents.set(monthId,id);
    selectedPlan = lastShowId = id;
    selectedTimelineItems.delete(id);
    eventViews.set(id,view);
    directoryReturn = true;
    showDirectory = false;
    render();
    $('event-back').focus({preventScroll:true});
    window.scrollTo(0,0);
  }

  function newShowDialog() {
    const dialog = el('dialog',undefined,'session-add-dialog show-create');
    dialog.setAttribute('aria-label','新しい本番');
    const clearError = () => { error.textContent=''; };
    const name = field('本番名','',clearError);
    const date = field('本番日','',clearError,'date');
    const input = date.querySelector('input');
    input.min = '2000-01-01';
    input.max = '2099-12-31';
    const error = el('p','','error');
    error.setAttribute('role','alert');
    const add = button('本番を追加して準備へ',() => {
      const title = name.querySelector('input').value.trim();
      if (!title) { error.textContent='本番名を入力してください。'; name.querySelector('input').focus(); return; }
      if (!input.value || !input.checkValidity()) { error.textContent='本番日を選んでください。'; input.focus(); return; }
      const next = monthKey(input.value);
      if (next !== monthId && hasChanges()) { error.textContent='別の月の本番を作る前に、編集中の変更を保存してください。'; return; }
      if (data.sessions.some(s => s.種別==='本番' && s.日付===input.value && eventTitle(s)===title)) {
        error.textContent='同じ日の同名の本番があります。一覧から選んでください。'; return;
      }
      if (next !== monthId && !switchMonth(next)) return;
      const session = createSession({date:input.value,type:'本番'},data.masters.places.filter(placeIsActive));
      dialog.close();
      stageSessions([session]);
      eventFor(session).本番名 = title;
      dirty.events.add(session.予定ID);
      eventBasicsOpen.set(session.予定ID,true);
      prepareShow(session,'day');
      message('追加しました。「下書きを保存」で保存してください。');
    },undefined,'primary');
    dialog.append(el('h2','新しい本番'),name,date,error,add,
      button('前年の本番から作る',()=>{dialog.close();openRepeat();}),
      button('キャンセル',()=>dialog.close()));
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    document.body.append(dialog);
    dialog.showModal();
  }

  function renderShowDirectory(panel) {
    const list = el('section',undefined,'show-directory');
    const title = el('h2','本番を選ぶ');
    title.id='show-list-title';
    title.tabIndex=-1;
    const head = el('div',undefined,'show-heading');
    head.append(title,button('＋ 新しい本番',newShowDialog,undefined,'primary'));
    list.append(head);
    const today = localDateKey();
    const shows = data.sessions.filter(s=>s.種別==='本番').sort((a,b)=>a.日付.localeCompare(b.日付));
    const upcoming = shows.filter(s=>s.日付>=today);
    const past = shows.filter(s=>s.日付<today).reverse();
    function card(s) {
      const id = s.予定ID;
      const row = el('article',undefined,'show-row');
      const open = button('',()=>prepareShow(s,'day'),undefined,'show-open');
      open.dataset.showId=id;
      const venue = data.events.find(e=>e.予定ID===id)?.会場;
      const date = el('span',s.日付.slice(0,4)+'年 '+dayLabel(s.日付),'show-date');
      date.append(stateBadge(s));
      open.append(date,el('strong',eventTitle(s)));
      if (venue) open.append(el('small',venue));
      const shortcuts = el('div',undefined,'show-shortcuts');
      for (const [key,label] of [['day','当日の流れ'],['stage','曲・MC'],['layout','配置図'],['review','振り返り']]) {
        const link = button(label,()=>prepareShow(s,key));
        link.setAttribute('aria-label',label+'　'+sessionLabel(s));
        shortcuts.append(link);
      }
      row.append(open,shortcuts);
      return row;
    }
    list.append(el('h3','これからの本番'));
    if (!upcoming.length) list.append(el('p','今後の本番はありません。「＋ 新しい本番」から追加できます。','muted'));
    for (const s of upcoming) list.append(card(s));
    if (past.length) {
      const history = el('details',undefined,'show-history');
      history.open = !upcoming.length || past.some(s=>s.予定ID===lastShowId || scheduleChanged(s));
      history.append(el('summary','終了した本番（'+past.length+'件）'));
      for (const s of past) history.append(card(s));
      list.append(history);
    }
    panel.append(list);
  }

  function openHandout(session, event, timeline, trigger, initialMode) {
    const page = el('section', undefined, 'child-print');
    const bar = el('div', undefined, 'child-controls');
    const sheet = el('article', undefined, 'child-sheet');
    const top = window.scrollY;
    const close = () => {
      page.remove();
      document.body.classList.remove('printing-children');
      document.removeEventListener('keydown', escape);
      trigger.focus({preventScroll:true});
      window.scrollTo(0, top);
    };
    const escape = e => { if (e.key === 'Escape') close(); };
    const back = button('‹ 戻る', close);
    bar.append(back, button('印刷・PDF保存', () => {
      document.activeElement.blur();
      window.print();
    }, undefined, 'primary'));
    const note = el('p', '配る前に内容を確認してください。各行の内容をタップして直せます。変更はこの用紙だけに反映され、戻ると消えます。', 'child-note');
    const editable = (value, label) => {
      const span = el('span', value || '未定');
      span.contentEditable = 'plaintext-only';
      span.setAttribute('aria-label', label);
      return span;
    };
    const head = el('div', undefined, 'child-head');
    head.append(el('strong', '平沼マーチングバンド'), el('span', '名前　　　　　　　　　　　'));
    sheet.append(head, el('h1', event['本番名'] || '本番の流れ'));
    const date = session['日付'];
    const when = date ? date.replace(/^(\d+)-(\d+)-(\d+)$/, (_,y,m,d) =>
      y+'年'+Number(m)+'月'+Number(d)+'日（'+'日月火水木金土'[new Date(y,m-1,d).getDay()]+'）') : '日付未定';
    sheet.append(el('div', when+'　'+(event['会場'] || '会場未定')));
    function row(parent, key, value, extra='') {
      const line = el('div', undefined, 'child-row '+extra);
      line.append(el('strong', key), editable(value, key+'の内容'));
      parent.append(line);
      return line;
    }
    const info = el('div', undefined, 'child-info');
    row(info, '集合', (session['集合'] || '時間未定')+'　'+placeName(session['場所ID']));
    row(info, '服装', event['衣装']);
    row(info, '持ち物', event['子どもの持ち物']);
    sheet.append(info);
    const items = timeline.filter(t => t['有効'] !== false && t['日区分'] !== '前日');
    const guardians = new Set(data.masters.guardians.map(g => g['保護者ID']));
    const allDay = items.filter(t => t.scope !== 'ステージ進行');
    const day = allDay.filter(t => {
      const ids = teacherIds(t['担当']);
      return !ids.length || !ids.every(id => guardians.has(id));
    });
    const skipped = allDay.length - day.length;
    for (const [key, label] of [['開始','演奏開始'],['終了','演奏終了'],['解散','解散']]) {
      if (session[key] && !day.some(t => t['時刻'] === session[key] && t['内容']?.includes(key))) {
        day.push({'時刻':session[key], '内容':label});
      }
    }
    day.sort(BandShared.compareTimeline);
    const stage = items.filter(t => t.scope === 'ステージ進行').map(stageDisplay).sort(BandShared.stageOrder);
    sheet.append(el('h2', '当日の流れ'));
    for (const t of day) {
      const place = BandShared.timelinePlace(t, data.masters.places);
      const title = t['内容'] === '子どもを引率して会場へ移動' ? 'みんなで会場へ移動' : t['内容'];
      row(sheet, t['時刻'] || '未定', [title, place].filter(Boolean).join('　／　'));
    }
    if (skipped) note.prepend('保護者だけが担当する予定を'+skipped+'件省いています。');
    if (!day.length) row(sheet, '予定', '未定');
    const times = ['開始','終了','解散'].map(k => k+' '+(session[k] || '未定')).join('　');
    sheet.append(el('div', times, 'child-times'), el('h2', 'ステージの順番'));
    let number = 0;
    for (const item of stage) {
      const song = item.kind === '曲';
      const mc = item.kind === 'MC';
      const cue = mc && window.WinterSample.mcLines.find(c => c.text === item.title);
      row(sheet, song ? (++number)+'曲目' : item.kind, mc ? cue?.label || 'お話' : item.title, song ? 'child-song' : 'child-cue');
    }
    if (!stage.length) row(sheet, '曲順', '未定');
    const script = el('article', undefined, 'child-sheet child-script');
    script.append(head.cloneNode(true), el('h1', 'MC台本'), el('div', when+'　'+(event['本番名'] || '本番名未定')));
    let mcIndex = 0, songIndex = 0;
    for (const item of stage) {
      if (item.kind !== 'MC') {
        const label = item.kind === '曲' ? (++songIndex)+'曲目' : item.kind;
        script.append(el('div', label+'　'+(item.title || '未定'), 'script-step'));
        continue;
      }
      const part = el('section', undefined, 'script-part');
      const original = window.WinterSample.mcLines.find(c => c.id === item.id && c.text === item.title);
      const title = 'MC '+(++mcIndex);
      const heading = el('h2', title+(original ? '　'+original.label : ''));
      const who = editable(item.stage.speakerNames.join('、'), title+'の話す人');
      const speaker = el('div', '話す人　', 'script-speaker');
      speaker.append(who);
      const lines = editable(item.title || '（台本未入力）', title+'のセリフ');
      lines.className = 'script-lines';
      if(SantaLines.active(item))SantaLines.render(lines,item.title);
      part.append(heading, speaker, lines);
      script.append(part);
    }
    if (!mcIndex) script.append(el('p', '当日のMCは登録されていません。'));
    const maps = el('article', undefined, 'child-sheet child-maps');
    const songs = session['予定ID'] === 'WINTER-SHOW' ? stage.filter(item => item.kind === '曲') : [];
    songs.forEach((song, index) => {
      const layout = data.layouts.find(l => l.active !== false && l.sessionId === session['予定ID'] && l.id === song.stage.layoutId);
      const part = el('section', undefined, 'song-map');
      const heading = el('div', undefined, 'child-head');
      heading.append(el('strong', event['本番名'] || '本番'), el('span', '配置図　'+(index+1)+' / '+songs.length));
      const board = window.WinterSample.fixedBoard(layout);
      const assigned = layout?.items.some(p => p.kind === 'person');
      part.append(heading, el('h2', (index+1)+'曲目　'+(song.title || '曲名未定')), board,
        el('div', assigned ? '— は担当者が入っていない楽器です。' : '担当未設定　楽器の位置だけを表示しています。', 'map-key'));
      maps.append(part);
    });
    const modes = el('div', undefined, 'child-modes');
    modes.setAttribute('role', 'group');
    modes.setAttribute('aria-label', '印刷する内容');
    const dayNote = note.textContent;
    const parts = [['day','当日の流れ',sheet], ['mc','MC台本',script]];
    if (songs.length) parts.push(['layout','配置図',maps]);
    const all = button('すべて選択', () => {
      for (const input of modes.querySelectorAll('input')) input.checked = true;
      refresh();
    });
    function refresh() {
      const inputs = [...modes.querySelectorAll('input')];
      parts.forEach(([, , section], i) => { section.hidden = !inputs[i].checked; });
      const empty = inputs.every(input => !input.checked);
      bar.lastElementChild.disabled = empty;
      all.disabled = inputs.every(input => input.checked);
      note.textContent = empty ? '印刷するものを選んでください。' :
        !sheet.hidden ? dayNote : !script.hidden ? '話す人とセリフをタップして直せます。変更はこの用紙だけに反映され、戻ると消えます。' :
        '曲順に全曲の配置図を印刷します。下が客席側です。';
    }
    for (const [value, label] of parts) {
      const option = el('label');
      const input = el('input');
      input.type = 'checkbox';
      input.value = value;
      input.checked = value === initialMode;
      input.addEventListener('change', refresh);
      option.append(input, label);
      modes.append(option);
    }
    modes.append(all);
    refresh();
    page.append(bar, modes, note, sheet, script);
    if (parts.length === 3) page.append(maps);
    document.body.append(page);
    document.body.classList.add('printing-children');
    document.addEventListener('keydown', escape);
    window.scrollTo(0, 0);
    back.focus({preventScroll:true});
  }

  function repeatButton() {
    return button('前年の本番から作る', openRepeat, undefined, 'repeat-start');
  }
  function repeatURL(date) {
    const url=new URL(location.href);
    url.searchParams.delete('copy');
    if(date) { url.searchParams.set('month',monthKey(date)); url.searchParams.set('back','event'); }
    if(location.protocol!=='file:') history.replaceState(history.state,'',url);
  }
  function openRepeat() {
    if (hasChanges()) return message('先に編集中の変更を保存してください。',true);
    const places=data.masters.places.filter(placeIsActive);
    RepeatEvent.open(data,places,draft=>{
      if (hasChanges()) return message('先に編集中の変更を保存してください。',true);
      const next=monthKey(draft.date);
      if(next!==monthId && !switchMonth(next)) return;
      const session=createSession({date:draft.date,type:'本番'},places);
      session.場所ID=draft.place;
      if(draft.times) timeFields.forEach(k=>{session[k]=draft.times[k]||'';});
      const id=session.予定ID, {layouts,rows}=draft.build(id);
      stageSessions([session]);
      Object.assign(eventFor(session),{本番名:draft.name,会場:draft.venue});
      dirty.events.add(id);
      data.layouts.push(...layouts);
      data.timelineItems.push(...rows);
      layouts.forEach(l=>dirty.layouts.add(l.id));
      rows.forEach(t=>dirty.timelineItems.add(t.項目ID));
      repeatURL(draft.date);
      openEventSchedule(session);
      showResult('複製しました。日時・会場・担当を確認し、「下書きを保存」を押してください。');
    });
  }
  function renderEvent() {
    const panel = $('panel'); const candidates = eventSessions();
    if (!showDirectory && candidates.length) return renderSelectedShow(panel,candidates);
    renderShowDirectory(panel);
    const references = data.references || {};
    const annual=el('details',undefined,'plan-fold');annual.append(el('summary','年間の本番候補・資料'));annual.append(references.status === 'ready' ? referenceEventEditor(references.annualEvents || []) : referenceImportCard());panel.append(annual);
  }
  function renderSelectedShow(panel,candidates) {
    const actions = el('div', undefined, 'event-links');
    const back = button('‹ 本番一覧', showEventList);
    back.id = 'event-back'; actions.append(back); panel.append(actions);
    if (!directoryReturn && selectedPlan) {
      actions.append(button('予定一覧に戻る', showPlanList));
      actions.classList.add('from-plan');
    }
    const preferred=selectedEvents.get(monthId) || (['santa','encore','home',null].includes(window.WinterSample?.view) && window.WinterSample.extraId);
    let selectedId = (candidates.find(s=>s['予定ID']===preferred) || candidates[0])['予定ID'];
    actions.append(button('出欠・当番を編集', () => editSession(candidates.find(s => s['予定ID'] === selectedId))));
    const selector = el('section', undefined, 'card event-selector');
    const body = el('div'); const draw = () => { body.replaceChildren(eventEditor(candidates.find(s => s['予定ID'] === selectedId))); updateSaveState(); };
    lastShowId = selectedId;
    if (directoryReturn || candidates.length === 1) {
      selector.append(el('h2', sessionLabel(candidates.find(s=>s.予定ID===selectedId)), 'single-event'));
    } else {
      selector.append(pills(candidates.map(s => [s['予定ID'], eventChoice(s)]), selectedId, id => {
        selectedId = id; selectedPlan = id; selectedEvents.set(monthId, id); draw();
      }, '編集する本番'));
    }
    selector.append(body); panel.append(selector); draw();
    if(openDialogue && selectedId===window.WinterSample.extraId){
      openDialogue=false;
      requestAnimationFrame(()=>{
        const row=body.querySelector('.santa-intro') || body.querySelector('.santa-dialogue');
        row?.scrollIntoView({block:'start'});
      });
    }
  }
  const eventViews = new Map(), selectedTimelineItems = new Map(), eventBasicsOpen = new Map();
  function openEventTemplate(session, onAdded) {
    if (document.querySelector('.event-template-dialog')) return;
    const sessionId = session['予定ID'];
    const names = ['リハーサル', '積み込み・搬出', '移動', '搬入・準備', '本番', '撤収・搬出', '帰校'];
    const existingNames = () => new Set(data.timelineItems.filter(item => item['予定ID'] === sessionId && item.scope !== 'ステージ進行' && item['日区分'] === '当日' && item['有効'] !== false).map(item => item['内容']));
    const selected = new Set(), existing = existingNames();
    const dialog = el('dialog', undefined, 'event-template-dialog'); dialog.setAttribute('aria-label', '基本の流れを追加');
    dialog.append(el('h2', '基本の流れを追加'), el('p', '平沼小での集合から、リハ・積み込み、会場への移動、帰校までのひな形です。必要な項目だけ選んでください。'), el('p', '集合・解散は日程の共通欄を使います。時刻は未定、場所は本番の会場で追加し、後から編集できます。既存の項目は変更しません。', 'muted'));
    names.forEach(name => {
      if (!existing.has(name)) selected.add(name);
      const choice = check(name + (existing.has(name) ? '（追加済み）' : ''), !existing.has(name), value => { if (value) selected.add(name); else selected.delete(name); add.disabled = !selected.size; });
      choice.children[0].disabled = existing.has(name); dialog.append(choice);
    });
    let committed = false;
    const add = button('選んだ項目を追加', () => {
      if (committed || !dialog.open || !selected.size) return;
      if (!data.sessions.some(item => item['予定ID'] === sessionId && item['種別'] === '本番')) { message('本番予定が見つかりません。追加を取り消して日程を確認してください。', true); return; }
      const present = existingNames(), added = [];
      let order = Math.max(0, ...data.timelineItems.filter(item => item['予定ID'] === sessionId && item.scope !== 'ステージ進行' && item['日区分'] === '当日').map(item => Number(item['並び順']) || 0));
      names.filter(name => selected.has(name) && !present.has(name)).forEach(name => {
        const item = { '項目ID': `TL-${crypto.randomUUID()}`, '予定ID': sessionId, '日区分': '当日', '時刻': '', '並び順': ++order, scope: '当日進行', '種別': '予定', '内容': name, stageJSON: JSON.stringify({placeText: data.events.find(event => event['予定ID'] === sessionId)?.['会場'] || ''}), '場所ID': '', '担当': '', '担当自由入力': '', '持ち物': '', '注意点': '', '有効': true };
        data.timelineItems.push(item); mark('timelineItems', item['項目ID']); added.push(item);
      });
      committed = true; dialog.close(); onAdded(added); message(added.length ? `${added.length}件の流れを追加しました。時刻・場所を確認して保存してください。` : '追加済みの項目はそのまま保持しました。');
    }, undefined, 'primary'); add.disabled = !selected.size;
    const cancel = button('キャンセル', () => { committed = true; dialog.close(); }); const actions = el('div', undefined, 'row'); actions.append(cancel, add); dialog.append(actions);
    dialog.addEventListener('close', () => { committed = true; dialog.remove(); }, { once: true }); document.body.append(dialog); dialog.showModal(); cancel.focus();
  }
  function openStageImport(session, onAdded) {
    if (hasChanges()) { message('未保存の変更があります。先に保存してから取り込んでください。', true); return; }
    if (document.querySelector('.stage-import-dialog')) return;
    const dialog = el('dialog', undefined, 'stage-import-dialog');
    dialog.setAttribute('aria-label', '曲・MCをまとめて取り込む');
    dialog.style.cssText = 'width:min(640px,calc(100vw - 24px));max-height:85vh;overflow:auto;box-sizing:border-box';
    const notice = el('p'); notice.setAttribute('role','status');
    const storageKey=window.WinterSample?.trial?'hiranuma.preview.start.v1':'hiranuma.preview.20261024.v1';
    let originalSnapshot;
    try { originalSnapshot=localStorage.getItem(storageKey); } catch (_) { message('保存データを読み取れません。取込を中止しました。',true); return; }
    const alreadyImported = prefix => {
      if(data.timelineItems.some(r=>r['項目ID'].startsWith(prefix)))return true;
      const raw=localStorage.getItem(storageKey);if(raw!==originalSnapshot)throw new Error('別画面で保存内容が変わりました。キャンセルして再読込後に確認してください。');
      if(!raw)return false;
      const saved=JSON.parse(raw),rows=saved.sheets.find(([name])=>name==='timeline_items')?.[1]||[];
      const column=rows[0]?.indexOf('項目ID');return column>=0&&rows.slice(1).some(row=>String(row[column]).startsWith(prefix));
    };
    const review = el('div'); let prepared = null, committed = false, generation = 0, readingFile=false;
    const source = field('取込用JSONを貼り付け', '', () => { generation++; prepared=null; review.replaceChildren(); }, 'textarea');
    const input = source.querySelector('textarea');
    const file = el('input'); file.type='file'; file.accept='.json,application/json'; file.setAttribute('aria-label','JSONファイルを選択');
    file.addEventListener('change', async () => { const n=++generation; readingFile=true;prepared=null;review.replaceChildren();try { const f=file.files[0];if(!f)return;if(f.size>200000)throw new Error('ファイルは200KB以内にしてください。');const t=await f.text();if(n===generation&&dialog.open)input.value=t; }catch(e){notice.textContent=e.message;} finally {readingFile=false;} });
    dialog.append(el('h2','曲・MCをまとめて取り込む'),el('p','端末内だけで処理します。既存項目を残して末尾へ追加します。追加後に下書きを保存してください。'),source,file,notice);
    // Use the normal textarea field; no clipboard permission or external request is needed.
    const inspect = button('内容を確認', async () => {
      const n=++generation; prepared=null;review.replaceChildren();notice.textContent='';
      try {
        if(readingFile)throw new Error('ファイルの読み込み完了後に確認してください。');
        if(input.value.length>200000)throw new Error('原稿は200KB以内にしてください。');
        const doc=JSON.parse(input.value);
        if(!doc || doc.format!=='band-stage-v1' || typeof doc.importId!=='string' || !/^[A-Za-z0-9_-]{1,80}$/.test(doc.importId))throw new Error('形式または取込IDを確認してください。');
        if(doc.eventDate!==session['日付'])throw new Error('原稿の日付と選択した本番の日付が違います。本番を選び直してください。');
        if(!Array.isArray(doc.items)||!doc.items.length||doc.items.length>100)throw new Error('項目数は1〜100件にしてください。');
        const items=doc.items.map((v,i)=>{
          if(!v || !['曲','MC'].includes(v.kind)||typeof v.text!=='string'||!v.text.trim()||v.text.length>10000|| (v.speakers!==undefined && (!Array.isArray(v.speakers)||v.speakers.length>20||v.speakers.some(s=>typeof s!=='string'||!s.trim()||s.length>100))))throw new Error(`${i+1}件目の種別・本文・担当を確認してください。`);
          return {kind:v.kind,text:v.text,speakers:v.speakers||[],ids:[]};
        });
        const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([session['予定ID'],doc.importId])));
        if(n!==generation||!dialog.open)return;
        const prefix='TL-IMPORT-'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')+'-';
        if(alreadyImported(prefix))throw new Error('この取込IDは追加済みです。再追加せず、既存項目を確認・編集してください。');
        const choices=[...active('guardians').map(p=>({id:p['保護者ID'],name:p['表示名'],label:`保護者：${p['表示名']} (${p['保護者ID']})`})),...sortedMembers().map(p=>({id:p['子どもID'],name:p['氏名'],label:`メンバー：${p['氏名']} (${p['子どもID']})`}))];
        review.append(el('h3',`追加先：${session['日付']} ／ ${eventTitle(session)}`),el('p',`${items.length}件を下記の順で末尾に追加します。同名曲も別項目として残します。`));
        items.forEach((item,index)=>{
          const card=el('section',undefined,'card');card.append(el('h3',`${index+1}. ${item.kind}`));const text=el('p',item.text);text.style.whiteSpace='pre-wrap';text.style.overflowWrap='anywhere';card.append(text);
          item.speakers.forEach((name,k)=>{const matches=choices.filter(p=>p.name===name);item.ids[k]=matches.length===1?matches[0].id:null;const label=`${index+1}件目 担当「${name}」`;const wrap=el('label',label),select=el('select');select.setAttribute('aria-label',label);[['','選択してください'],['__none','未設定のまま追加'],...choices.map(p=>[p.id,p.label])].forEach(([id,title])=>{const opt=el('option',title);opt.value=id;select.append(opt);});select.value=item.ids[k]||'';select.addEventListener('change',()=>{item.ids[k]=select.value||null;});wrap.append(select);card.append(wrap);});
          if(!item.speakers.length)card.append(el('p','担当：未指定（追加後に設定できます）','muted'));review.append(card);
        });
        let confirmed=false;review.append(check('対象の本番・順序・本文・担当を確認しました',false,v=>confirmed=v));
        prepared={prefix,items};
        review.append(button('確認した項目を追加',()=>{
          if(committed||!prepared||!dialog.open)return;
          if(!confirmed||items.some(v=>v.ids.some(id=>id===null))){notice.textContent='確認チェックと担当の選択（または未設定）を完了してください。';return;}
          try { if(hasChanges()||alreadyImported(prefix)){notice.textContent='画面の変更を先に保存し、追加済み項目を確認してください。';return;} } catch(e) {notice.textContent=e.message;return;}
          let order=Math.max(0,...data.timelineItems.filter(r=>r['予定ID']===session['予定ID']&&r.scope==='ステージ進行').map(r=>Number(r['並び順'])||0));
          const added=items.map((v,i)=>({'項目ID':prefix+i,'予定ID':session['予定ID'],'日区分':'当日','時刻':'','並び順':++order,scope:'ステージ進行','種別':v.kind,'内容':v.text,stageJSON:JSON.stringify({speakers:[...new Set(v.ids.filter(id=>id&&id!=='__none'))]}),'場所ID':'','担当':'','担当自由入力':'','持ち物':'','注意点':'','有効':true}));
          committed=true;data.timelineItems.push(...added);added.forEach(r=>mark('timelineItems',r['項目ID']));dialog.close();onAdded(added);message(`${added.length}件を追加しました。画面上部の「下書きを保存」で保存してください。`);
        },undefined,'primary'));
      } catch(e) { notice.textContent=e instanceof SyntaxError?'JSONを読み取れません。原稿全体をコピーしてください。':e.message; }
    });
    dialog.append(inspect,review,button('キャンセル',()=>dialog.close()));
    dialog.addEventListener('close',()=>{generation++;prepared=null;dialog.remove();},{once:true});document.body.append(dialog);dialog.showModal();
  }
  const reviewDrafts = new Map();
  function eventReview(session, event) {
    const id = session['予定ID'];
    const fields = [
      ['good','良かった点','うまくいった準備や、当日の動き'],
      ['improve','反省点・改善点','困ったことと、次に変えたいこと'],
      ['next','次回への引き継ぎ','次の担当者に伝えたい手順や注意点'],
      ['memo','その他メモ','会場や持ち物についての覚え書きなど']
    ];
    const box = el('section', undefined, 'event-review');
    box.append(el('h2','本番の振り返り'), el('p','運営用・このブラウザーに自動保存。保護者・先生の画面や配布プリントには載りません。','muted'));
    const past = el('details');
    past.append(el('summary','前回の振り返りを見る'));
    const title = (event['本番名'] || '').trim();
    const previous = data.sessions.filter(s => s['予定ID'] !== id && s['種別'] === '本番' &&
      s['日付'] && s['日付'] < session['日付'] && title &&
      data.events.some(e => e['予定ID'] === s['予定ID'] && e['本番名']?.trim() === title))
      .sort((a,b) => b['日付'].localeCompare(a['日付']))
      .find(s => data.reviews[s['予定ID']]);
    let record;
    if (previous) {
      record = data.reviews[previous['予定ID']];
      past.append(el('strong', previous['日付']+'　'+title));
    } else if (id === 'WINTER-SHOW' && title === 'クリスマスコンサート（見本）') {
      past.append(el('strong','前年の記入例（架空）'));
      record = {good:'集合時に楽器ごとの担当を確認できた。', improve:'搬入口で台車が重なった。次回は運ぶ順番を決めておく。',
        next:'会場に搬入口の利用時間を確認し、引率係にも伝える。', memo:'譜面を留めるクリップがあると便利。'};
    } else past.append(el('p','同じ本番名で、今回より前の振り返りはありません。'));
    if (record) for (const [key,label] of fields) {
      if (record[key]) past.append(el('h3', label),el('p',record[key]));
    }
    const status = el('span');
    status.setAttribute('role','status');
    const retry = button('再保存', save);
    retry.hidden = true;
    const state = el('div', undefined, 'review-state');
    state.append(status, retry);
    box.append(past, state);
    const draft = reviewDrafts.get(id) || {base:data.reviews[id], values:{...data.reviews[id]}};
    function save() {
      try {
        const saved = api.saveReview(id, draft.values, draft.base);
        if (saved) data.reviews[id] = saved;
        else delete data.reviews[id];
        draft.base = saved;
        reviewDrafts.delete(id);
        status.textContent = saved ? 'このブラウザーに保存済み' : '記入なし';
        status.className = 'success';
        retry.hidden = true;
      } catch (error) {
        reviewDrafts.set(id,draft);
        status.textContent = '未保存　'+error.message;
        status.className = 'error';
        retry.hidden = false;
      }
    }
    status.textContent = draft.base ? 'このブラウザーに保存済み' : '記入なし';
    if (reviewDrafts.has(id)) save();
    for (const [key,label,hint] of fields) {
      const wrap = el('label',label);
      const input = el('textarea');
      input.rows = 3;
      input.placeholder = hint;
      input.value = draft.values[key] || '';
      input.addEventListener('input', () => { draft.values[key] = input.value; save(); });
      wrap.append(input);
      box.append(wrap);
    }
    return box;
  }

  function eventEditor(session) {
    const sessionId=session['予定ID'];const wrap=el('div',undefined,'event-workspace');const event=eventFor(session);
    wrap.id=`event-day-${sessionId}`;
    const heading = el('section', undefined, 'event-heading');
    const basic = el('details', undefined, 'event-basic plan-fold');
    const summary = el('summary', '本番の基本情報');
    const placeLabel = el('span', event['会場'] || '会場未定');
    summary.append(placeLabel);
    basic.open = eventBasicsOpen.get(sessionId) ?? !event['本番名'];
    basic.addEventListener('toggle', () => { if (basic.isConnected) eventBasicsOpen.set(sessionId, basic.open); });
    function refreshEventLabel() {
      const current = $('panel').querySelector('.single-event, .event-selector > .pills [aria-pressed="true"]');
      if (current) current.textContent = current.classList.contains('single-event')?sessionLabel(session):eventChoice(session);
    }
    heading.append(field('本番名', event['本番名'], value => {
      event['本番名'] = value; mark('events', eventKey(event)); refreshEventLabel();
    }));
    const essentials = el('div', undefined, 'grid');
    essentials.append(sessionDate('日付', session['日付'], value => { session['日付'] = value; mark('sessions', sessionId); refreshEventLabel(); }), field('会場', event['会場'], value => { event['会場'] = value; placeLabel.textContent = value || '会場未定'; mark('events', sessionId); }));
    timeFields.forEach(key => essentials.append(sessionTime(key + '（未定可）', session[key], value => { session[key] = value; mark('sessions', sessionId); }, key==='解散')));
    heading.append(essentials, el('p', '時刻は数字で入力（例 930 → 09:30）。空欄は未定です。', 'muted'), button('時刻を未定にする', () => { timeFields.forEach(key => { session[key] = ''; }); mark('sessions', sessionId); render(); }), placePicker(session, () => render()), field('共有備考', session['備考'], value => { session['備考'] = value; mark('sessions', sessionId); }, 'textarea'));

    let view=eventViews.get(sessionId)||(openDialogue && sessionId===window.WinterSample.extraId?'stage':
      ['stage','layout','review'].includes(window.WinterSample?.view)?window.WinterSample.view:'day');
    if(openDialogue && view==='stage')eventViews.set(sessionId,view);
    const timeline=data.timelineItems.filter(item=>item['予定ID']===sessionId);
    const toolbar=el('div',undefined,'event-toolbar');const tabsBox=el('div',undefined,'event-view-tabs');const actions=el('div',undefined,'event-actions');const body=el('div');
    const rows=()=>timeline.filter(item=>item['有効']!==false && (view==='stage'?item.scope==='ステージ進行':item.scope!=='ステージ進行')).sort((a,b)=>(a['日区分']==='前日'?0:1)-(b['日区分']==='前日'?0:1)||(view==='stage'?Number(a['並び順']||0)-Number(b['並び順']||0):BandShared.compareTimeline(a,b)));
    const notices = el('details', undefined, 'plan-fold');
    notices.append(el('summary','衣装・持ち物・全体連絡'));
    for (const key of ['衣装','子どもの持ち物','全体連絡']) {
      notices.append(field(key,SantaLines.notice(sessionId,event[key]),value => { event[key] = value; mark('events',sessionId); },key === '衣装' ? 'text' : 'textarea'));
    }
    basic.append(summary, heading);
    const times = el('p',undefined,'event-times');
    const timingNote = el('p',undefined,'warning');
    const castPanel=el('div');
    castPanel.append(SantaLines.roster(sessionId));
    const refreshTimes = () => {
      times.textContent = ['集合','開始','解散'].map(key => key + ' ' + (session[key] || '未定')).join('　');
      timingNote.replaceChildren();
      if(sessionId===window.WinterSample?.extraId && session['備考']?.includes('要確認')){
        const parts=session['備考'].split(' ／ ');
        parts.forEach((part,i)=>{if(i) timingNote.append(el('br'));timingNote.append(part);});
      }
      timingNote.hidden=!timingNote.textContent || view!=='day';
    };
    refreshTimes(); heading.addEventListener('input', refreshTimes);
    const status = el('p',undefined,'reorder-notice');
    status.setAttribute('role','status');
    let reordering = false;
    function select(item) {
      if (item) selectedTimelineItems.set(sessionId,item['項目ID']);
      else selectedTimelineItems.delete(sessionId);
      reordering = false;
      draw();
      const target = item ? actions.querySelector('button') : tabsBox.querySelector('[aria-pressed=true]');
      target?.focus({preventScroll:true});
      toolbar.scrollIntoView({block:'nearest'});
    }
    function add(kind, anchor) {
      const scope = view === 'day' ? '当日進行' : 'ステージ進行';
      const item = {
        '項目ID':'TL-' + crypto.randomUUID(), '予定ID':sessionId, '日区分':anchor?.['日区分'] || '当日',
        '時刻':'', '並び順':Math.max(0,...timeline.map(row=>Number(row['並び順'])||0))+1,
        scope, '種別':kind, '内容':'', stageJSON:JSON.stringify({placeText:view === 'day' ? event['会場'] || '' : ''}),
        '場所ID':'','担当':'','担当自由入力':'','持ち物':'','注意点':'','有効':true
      };
      timeline.push(item); data.timelineItems.push(item);
      if (anchor) BandShared.reorderTimeline(timeline,item['項目ID'],anchor['項目ID'],true).forEach(row => mark('timelineItems',timelineKey(row)));
      mark('timelineItems',timelineKey(item));
      if (kind==='MC') {
        selectedTimelineItems.delete(sessionId);
        draw();
        const line=[...body.querySelectorAll('.mc-inline')].find(n=>n.dataset.itemId===timelineKey(item));
        line?.querySelector('textarea')?.focus({preventScroll:true});
        line?.scrollIntoView({block:'center'});
      } else select(item);
    }
    function addButtons(box, anchor) {
      if (view === 'day') box.append(button(anchor ? '続けて予定を追加' : '＋ 予定を追加', () => add('予定',anchor), undefined, anchor ? '' : 'primary'));
      else for (const kind of ['曲','MC']) box.append(button('＋ ' + kind, () => add(kind,anchor), undefined, !anchor && kind === '曲' ? 'primary' : ''));
    }
    function move(item, target, after) {
      if (!target || item === target || item['日区分'] !== target['日区分']) return;
      if (view === 'day' && item['時刻'] !== target['時刻']) {
        status.textContent = '時刻が異なる予定は、時刻を編集して順番を変えられます。';
        return;
      }
      const changed = BandShared.reorderTimeline(timeline,item['項目ID'],target['項目ID'],after);
      if (!changed.length) return;
      changed.forEach(row => mark('timelineItems',timelineKey(row)));
      draw();
      const index = rows().filter(row => row['日区分'] === item['日区分']).indexOf(item);
      status.textContent = (item['内容'] || '未入力') + 'を' + (index+1) + '番目に移動しました。';
      const moved = [...body.querySelectorAll('[data-item-id]')].find(node => node.dataset.itemId === item['項目ID']);
      moved?.scrollIntoView({block:'nearest'});
    }
    function drawList(items) {
      const dayView = view === 'day';
      const more = el('details',undefined,'plan-fold event-preview');
      const receive = added => { timeline.push(...added); select(null); };
      if (reordering) {
        actions.append(button('並べ替えを終了', () => { reordering=false; draw(); }, undefined, 'primary'));
        status.textContent = dayView ? '同じ日・同じ時刻の予定を移動できます。時刻の違う予定は時刻順に並びます。' : '同じ日の曲・MCを矢印で移動できます。';
      } else {
        addButtons(actions);
        if (items.length > 1) actions.append(button('並べ替え', () => { reordering=true; draw(); }));
      }
      if (!items.length) body.append(el('p', dayView ? '当日の予定はまだありません。' : '曲・MCはまだありません。','muted'));
      if (!dayView && !reordering && items.some(t=>t['種別']==='MC')) {
        body.append(el('p','台本を入力し、話す人を選びます。マイクの受け渡しは「詳細」で設定できます。','muted'));
      }
      let dragging;
      for (const day of ['前日','当日']) {
        const group = items.filter(item => item['日区分'] === day);
        if (!group.length) continue;
        if (items.some(item => item['日区分'] === '前日')) body.append(el('h3',day));
        group.forEach((item,index) => {
          const line = el('div',undefined,'program-line');
          line.dataset.itemId = item['項目ID'];
          const isMC = !dayView && item['種別']==='MC';
          const original = window.WinterSample?.mcLines.find(c=>c.id===item['項目ID'] && c.text===item['内容']);
          const label = original?.label || (isMC ? (item['内容']||'').trim().split('\n')[0].slice(0,24) : item['内容']) || '内容未入力';
          const row = button('', () => select(item),undefined,'program-entry');
          const prefix = dayView ? item['時刻'] || '未定' : (index+1) + '. ' + item['種別'];
          row.append(el('strong',prefix),el('span',label));
          row.setAttribute('aria-label',day + ' ' + prefix + ' ' + label + 'を編集');
          const stage = dayView ? null : stageDisplay(item).stage;
          const detail = dayView ? BandShared.timelinePlace(item,data.masters.places) :
            item['種別'] === 'MC' ? '話す担当　' + (stage.speakerNames.join('、') || '未定') :
            data.layouts.find(l => l.sessionId === sessionId && l.id === stage.layoutId && l.active !== false)?.name;
          if (isMC && !reordering) {
            line.classList.add('mc-inline');
            const title=el('div',undefined,'mc-heading');
            const speaker=stage.speakerNames.join('、') || '未指定';
            row.replaceChildren(el('span','詳細'));
            row.setAttribute('aria-label',prefix+'の担当・マイクなどの詳細');
            let heading=original?.label || '台本';
            if(sessionId===window.WinterSample?.extraId && timeline.some(t=>t['項目ID']===sessionId+'-DIALOGUE')){
              const first=timeline.some(t=>t['項目ID']===sessionId+'-INTRO')?'-INTRO':'-T9';
              if(item['項目ID']===sessionId+first){heading='サンタ・曲の前';line.classList.add('santa-intro');}
              if(item['項目ID']===sessionId+'-DIALOGUE'){heading='サンタ・2番の後';line.classList.add('santa-dialogue');}
            }
            title.append(el('strong',prefix),el('span',heading),row);
            const grow=el('div',undefined,'mc-script');
            const input=el('textarea');
            input.rows=2;
            input.value=SantaLines.mapText(item,item['内容'] || '');
            input.placeholder='ここにMCの台本を入力';
            input.setAttribute('aria-label',day+' '+prefix+' '+speaker+'の台本');
            const note=el('small',undefined,'mc-note');
            const sync=()=>{
              grow.dataset.copy=input.value;
              note.textContent=!input.value.trim()?'台本が未入力です':dirty.timelineItems.has(timelineKey(item))?'未保存':'';
            };
            input.addEventListener('input',()=>{
              item['内容']=SantaLines.mapText(item,input.value,true);
              mark('timelineItems',timelineKey(item));
              sync();
              more.open=false;
            });
            sync();
            grow.append(input);
            const draft=BandShared.readStage(item);
            const reminder=el('small',undefined,'mc-warning');
            const speakers=mcPeople(draft,'speakers',()=>{
              item.stageJSON=JSON.stringify(draft);
              mark('timelineItems',timelineKey(item));
              input.setAttribute('aria-label',day+' '+prefix+'の台本');
              reminder.textContent=draft.microphones.length?'マイクの受け渡しは変更していません。「詳細」で確認できます。':'';
              sync();more.open=false;
            },item);
            line.append(title);
            if(SantaLines.active(item))SantaLines.editor(line,grow,input,heading);
            else line.append(grow);
            line.append(speakers,reminder,note);
          } else {
            if (detail) row.append(el('small',detail,'muted'));
            line.append(row);
          }
          if (reordering) {
            line.draggable = true;
            line.addEventListener('dragstart', e => { dragging=item; e.dataTransfer.setData('text/plain',item['項目ID']); });
            line.addEventListener('dragend', () => { dragging=null; });
            line.addEventListener('dragover', e => { if (dragging) e.preventDefault(); });
            line.addEventListener('drop', e => {
              e.preventDefault();
              if (dragging) move(dragging,item,e.clientY > line.getBoundingClientRect().top + line.offsetHeight/2);
            });
            for (const delta of [-1,1]) {
              const target = group[index+delta];
              const arrow = button(delta < 0 ? '↑' : '↓', () => move(item,target,delta>0));
              arrow.disabled = !target || (dayView && item['時刻'] !== target['時刻']);
              arrow.setAttribute('aria-label',label + (delta < 0 ? 'を上へ' : 'を下へ'));
              line.append(arrow);
            }
          }
          body.append(line);
        });
      }
      if (reordering) return;
      const bulk = dayView ? button('基本の流れを追加',()=>openEventTemplate(session,receive)) :
        button('曲・MCをまとめて取り込む',()=>openStageImport(session,receive));
      bulk.className = 'event-bulk';
      body.append(bulk);
      if (dayView) body.append(notices);
      if (items.length) {
        more.append(el('summary', dayView ? '当日の流れをプレビュー' : '今・次の確認画面を見る'));
        const output = el('div');
        more.append(output);
        more.addEventListener('toggle', () => {
          if (!more.open) return;
          output.replaceChildren();
          if (dayView) BandShared.renderDaySchedule(output,session,timeline,data.masters.places);
          else BandShared.renderProgress(output,items.map(stageDisplay),data.layouts.filter(l=>l.sessionId===sessionId),'','admin-'+sessionId);
        });
        body.append(more);
      }
    }
    const revisionNote = el('p','保護者には前回の内容を表示中です。変更を反映するには再公開してください。','revision-note');
    revisionNote.hidden = !revised(session);
    const handout = button('印刷', () => openHandout(session, event, timeline, handout, view === 'stage' ? 'mc' : view === 'layout' ? 'layout' : 'day'), undefined, 'child-open');
    function draw() {
      handout.setAttribute('aria-label',view === 'stage' ? 'MC台本を印刷' : view === 'layout' ? '配置図を印刷' : '子ども用プリントを印刷');
      const canPrintMaps = sessionId === 'WINTER-SHOW' && timeline.some(t => t['有効'] !== false && t['日区分'] !== '前日' && t.scope === 'ステージ進行' && t['種別'] === '曲');
      handout.hidden = !window.WinterSample || view === 'review' || (view === 'layout' && !canPrintMaps) || reordering || selectedTimelineItems.has(sessionId);
      const views = [['day','当日の流れ'],['stage','曲・MC'],['layout','配置図']];
      if (window.WinterSample) views.push(['review','振り返り']);
      tabsBox.classList.toggle('winter-views', Boolean(window.WinterSample));
      tabsBox.replaceChildren(pills(views,view,id=>{
        view=id; eventViews.set(sessionId,id); select(null);
      },'本番画面の切替'));
      actions.replaceChildren(); body.replaceChildren(); status.textContent='';
      const items = rows();
      const current = items.find(item => item['項目ID'] === selectedTimelineItems.get(sessionId));
      basic.hidden = view !== 'day' || Boolean(current) || reordering;
      times.hidden = basic.hidden;
      castPanel.hidden = basic.hidden || !castPanel.childElementCount;
      refreshTimes();
      actions.hidden = view === 'layout' || view === 'review';
      if (view === 'review') body.append(eventReview(session, event));
      else if (view === 'layout') {
        if (window.WinterSample && sessionId==='WINTER-SHOW') {
          const songs=timeline.filter(t=>t['有効']!==false && t.scope==='ステージ進行' && t['種別']==='曲');
          body.append(window.WinterSample.songBoard(songs.map(stageDisplay),data.layouts,'',{
            members: sortedMembers(),
            applyBase(changes,base) {
              if (busy) return false;
              for (const {layout,items} of changes) {
                layout.items=items;
                dirty.layouts.add(layout.id);
              }
              data.pendingWinterBase=base;
              $('operation-result').hidden=true;
              updateSaveState();
              return true;
            },
            update(item,layout,pairs) {
              if (busy) return;
              const row=songs.find(t=>t['項目ID']===item.id);
              const stage=BandShared.readStage(row);
              if (!layout || songs.some(t=>t!==row && BandShared.readStage(t).layoutId===layout.id)) {
                layout={id:'LAY-'+crypto.randomUUID(),sessionId,name:item.title,notes:'固定配置',items:[],active:true};
                data.layouts.push(layout);
                stage.layoutId=item.stage.layoutId=layout.id;
                if (stage.changes==='担当の記載なし。配置は要確認') stage.changes='';
                row.stageJSON=JSON.stringify(stage);
                mark('timelineItems',timelineKey(row));
              }
              layout.items=pairs;
              mark('layouts',layout.id);
            }
          }));
        } else body.append(layoutEditor(session));
      }
      else if (current) {
        const back = button(view === 'day' ? '‹ 流れに戻る' : '‹ 曲・MCに戻る', () => {
          select(null);
          const line=[...body.querySelectorAll('.mc-inline')].find(n=>n.dataset.itemId===timelineKey(current));
          line?.scrollIntoView({block:'center'});
        });
        actions.append(back);
        const editor = timelineEditor(current, () => {
          if (current['有効'] === false) select(null);
          else if (!rows().includes(current)) {
            view = current.scope === 'ステージ進行' ? 'stage' : 'day';
            eventViews.set(sessionId,view);
            select(current);
            status.textContent = (view==='stage'?'「曲・MC」':'「当日の流れ」')+'に移しました。';
          }
          else draw();
        });
        const insert = el('div',undefined,'event-actions');
        if (current['種別']==='MC') insert.append(el('p','一覧に戻っても入力は残ります。画面上部の「下書きを保存」で全タブの変更をまとめて保存します。','muted'));
        addButtons(insert,current);
        body.append(editor,insert);
      } else drawList(items);
      updateSaveState();
    }
    toolbar.append(tabsBox);
    wrap.append(toolbar,revisionNote,times,timingNote,castPanel,handout,basic,actions,status,body);
    draw();
    return wrap;
  }
  const selectedLayouts = new Map(), selectedLayoutItems = new Map();
  function layoutEditor(session) {
    data.layouts ||= [];
    const candidates = data.layouts.filter(row=>row.sessionId===session['予定ID'] && row.active!==false);
    let layout = candidates.find(row=>row.id===selectedLayouts.get(session['予定ID'])) || candidates[0];
    const wrap = el('section', undefined, 'event-layout');
    if (!layout) { wrap.append(button('配置図を作成', () => { const row = { id: `LAY-${crypto.randomUUID()}`, sessionId: session['予定ID'], name: '演奏時の配置', notes: '', items: [], active: true }; data.layouts.push(row); mark('layouts', row.id); wrap.replaceWith(layoutEditor(session)); }, undefined, 'primary')); return wrap; }
    const display=item=>SantaLines.layoutLabel(layout,item);
    const memberLabel=m=>SantaLines.memberName(layout.sessionId,m['氏名'],m['子どもID']);
    const name = el('strong',layout.name || '図名未設定');
    const selector = candidates.length === 1 ? name : pills(candidates.map(l=>[l.id,l.name]),layout.id,id=>{
      selectedLayouts.set(session['予定ID'],id); wrap.replaceWith(layoutEditor(session));
    },'編集する配置図');
    wrap.append(selector);
    const create = button('別の曲の配置図を作成',()=>{const row={id:`LAY-${crypto.randomUUID()}`,sessionId:session['予定ID'],name:'新しい曲の配置',notes:'',items:[],active:true};data.layouts.push(row);selectedLayouts.set(session['予定ID'],row.id);mark('layouts',row.id);render();});
    let selected = selectedLayoutItems.get(layout.id) || '';
    const update = () => mark('layouts', layout.id);
    const metadata = el('details', undefined, 'layout-settings'); metadata.append(el('summary', '図名・備考'), field('図名', layout.name, value => { layout.name = value; (selector.querySelector('[aria-pressed=true]') || name).textContent = value || '図名未設定'; update(); }), field('備考', layout.notes, value => { layout.notes = value; update(); }, 'textarea'));
    const openLarge = id => BandLayoutEditor.open({ layout, selectedId: id, onChange: update, isDirty: () => dirty.layouts.has(layout.id), save: async () => { if (dirty.sessions.has(layout.sessionId)) throw new Error('本番の予定も未保存です。閉じて画面上部の「下書きを保存」を押すと、配置も一緒に保存できます。'); if (!await askAction('配置図を下書きに保存しますか？', ['この配置図だけ保存します。公開中の本番は再公開まで共有日程から外れます。'],[sessionLabel(session)],'下書きに保存')) throw new Error('保存を取り消しました。変更は残っています。'); await api.request('admin_save_layouts', { records: [layout] }); dirty.layouts.delete(layout.id); const fresh = await api.request('admin_bootstrap'); data.shared = fresh.shared; data.months = fresh.months; data.sessions.forEach(row => { const saved = fresh.sessions.find(s => s['予定ID'] === row['予定ID']); if (saved) row['確定状態'] = saved['確定状態']; }); updateSaveState(); }, onClose: id => { selected = id; selectedLayoutItems.set(layout.id, id); redraw(); editLarge.focus({preventScroll:true}); } });
    const editLarge = button('配置図を大きく編集', () => openLarge(selected), undefined, 'primary layout-open-editor');
    const drawing = el('div'); const controls = el('div');
    const redraw = () => {
      drawing.replaceChildren(); controls.replaceChildren();
      BandShared.renderLayout(drawing, layout, id => { selected = id; selectedLayoutItems.set(layout.id, id); openLarge(id); });
      controls.append(pills(layout.items.map(item => [item.id, `${item.kind === 'person' ? '人' : BandShared.layoutModel.pairedPerson(layout,item) ? '担当楽器' : '楽器'}：${display(item)}${item.kind === 'person' && BandShared.layoutModel.pairedInstrument(layout,item.id) ? `／${BandShared.layoutModel.pairedInstrument(layout,item.id).label}` : ''}`]), selected, id => { selected = id; selectedLayoutItems.set(layout.id, id); redraw(); }, '配置項目を選択'));
      const item = layout.items.find(item => item.id === selected);
      if (!item) return;
      const person = item.kind === 'person' ? item : BandShared.layoutModel.pairedPerson(layout, item);
      if (person) {
        const assigned = BandShared.layoutModel.pairedInstrument(layout,person.id);
        const input = document.createElement('input'); input.value = assigned?.label || ''; input.placeholder = '担当楽器未設定'; input.maxLength = 40; input.setAttribute('aria-label', `${display(person)}の担当楽器（この配置図）`);
        const label = el('label', `${display(person)}の担当楽器（この配置図）`); label.append(input);
        input.addEventListener('input', () => { try { BandShared.layoutModel.setInstrument(layout,person.id,input.value); update(); drawing.replaceChildren(); BandShared.renderLayout(drawing,layout,id => { selected=id; selectedLayoutItems.set(layout.id,id); openLarge(id); }); } catch(error) { message(error.message,true); } }); controls.append(label, el('p','楽器名の変更はこの配置図だけに反映します。名簿の担当楽器は変更しません。','muted'));
      }
      controls.append(el('h3', `選択：${display(item)}`), button('選択した項目を外す', () => { BandShared.layoutModel.remove(layout, selected); selected = layout.items[0]?.id || ''; update(); redraw(); }, undefined, 'danger'));
    };
    const add = (kind, label, memberId = '') => { if (layout.items.length >= 100) { message('配置は100項目までです。', true); return; } const item = { id: `POS-${crypto.randomUUID()}`, kind, label, memberId, x: 20 + (layout.items.length % 4) * 20, y: 25 + (Math.floor(layout.items.length / 4) % 3) * 20 }; layout.items.push(item); selected = item.id; update(); redraw(); return item; };
    const members = el('details'); members.append(el('summary', '＋人を追加（メンバーから選択）'), pills(sortedMembers().map(member => [member['子どもID'], memberLabel(member)]), '', id => { if (layout.items.some(item => item.memberId === id)) { message('このメンバーは配置済みです。', true); return; } add('person', data.masters.members.find(member => member['子どもID'] === id)['氏名'], id); }, '配置するメンバー'));
    const instruments = el('details'); instruments.append(el('summary', '＋楽器を追加')); const instrumentChoices = (data.instruments || []).filter(item => bool(item['有効'])); if (instrumentChoices.length) instruments.append(pills(instrumentChoices.map(item => [item['楽器ID'], item['表示名']]), '', id => { const instrument = instrumentChoices.find(item => item['楽器ID'] === id); if (instrument) add('instrument', instrument['表示名']); }, '登録済み楽器から追加')); else instruments.append(el('p', '登録済みの楽器はありません。自由入力で追加できます。', 'muted')); const input = document.createElement('input'); input.placeholder = '楽器名（40文字以内）'; input.maxLength = 40; input.setAttribute('aria-label', '追加する楽器名'); const freeInstrument = el('div', undefined, 'row'); freeInstrument.append(input, button('自由入力で追加', () => { if (!input.value.trim()) return; add('instrument', input.value.trim()); input.value = ''; })); instruments.append(el('p', '自由入力はこの配置図だけに追加します。楽器マスターには登録しません。', 'muted'), freeInstrument);
    const combinedMembers = el('details'); combinedMembers.append(el('summary', '＋名前と担当楽器を一体で追加'), pills(sortedMembers().map(member => [member['子どもID'], `${memberLabel(member)}／${member['基本担当楽器'] || '担当楽器未設定'}`]), '', id => {
      const member = data.masters.members.find(member => member['子どもID'] === id); let person = layout.items.find(item => item.kind === 'person' && item.memberId === id);
      if (person) { selected=person.id; BandShared.layoutModel.setMode(layout,'combined'); redraw(); message('このメンバーは配置済みです。担当楽器を確認・変更できます。'); return; }
      person=add('person',member['氏名'],id);
      if (!person) return;
      try { BandShared.layoutModel.setInstrument(layout,person.id,member['基本担当楽器'] || ''); BandShared.layoutModel.setMode(layout,'combined'); update(); redraw(); } catch(error) { message(error.message,true); }
    }, '一体で配置するメンバー'));
    const settings = el('details', undefined, 'layout-settings'); settings.append(el('summary', '人・楽器の追加と設定'), controls, members, combinedMembers, instruments);
    wrap.append(editLarge, drawing, settings, metadata, create); redraw(); return wrap;
  }
  function assignmentEditor(item,set) {
    const box=el('details',undefined,'assignment');
    const summary=el('summary');
    const families=new Map(data.masters.households.map(h=>[h['家庭ID'],h['家庭名']]));
    const members=sortedMembers();
    const kids=members.map(p=>({
      id:p['子どもID'], name:SantaLines.name(item,p['氏名'],p['子どもID']),
      family:families.get(p['家庭ID'])||'', home:p['家庭ID'], role:'子ども'
    }));
    const adults=active('guardians').map(p=>({
      id:p['保護者ID'], name:p['表示名'], family:families.get(p['家庭ID'])||'', role:'保護者',
      children:kids.filter(k=>k.home && k.home===p['家庭ID']).map(k=>k.name).join('・')
    }));
    const roster=new Map([...adults,...kids].map(p=>[p.id,p]));
    const selected=new Set(teacherIds(item['担当']));
    const current=el('div',undefined,'assignment-current');
    const results=el('div',undefined,'assignment-results');
    const search=el('input'); search.type='search';
    const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/\s/g,'');
    let role='保護者';
    const tabs=pills([['保護者','保護者'],['子ども','子ども']],role,value=>{
      role=value; search.value=''; populate();
    },'担当者を探す');
    function toggle(id) {
      if (selected.has(id)) selected.delete(id); else selected.add(id);
      set('担当',[...selected].join(','));
      showSelected();
    }
    function showSelected() {
      summary.textContent='担当者（'+(selected.size?selected.size+'人':'未選択')+'）';
      current.replaceChildren();
      for (const id of selected) {
        const p=roster.get(id);
        const label=p?[p.role,p.name,p.family].filter(Boolean).join('・'):'旧担当（名簿外）';
        const remove=button(label+' ×',()=>toggle(id));
        remove.setAttribute('aria-label',label+'を外す');
        current.append(remove);
      }
      for (const b of results.querySelectorAll('button')) {
        const on=selected.has(b.dataset.person);
        b.setAttribute('aria-pressed',String(on));
        b.lastChild.textContent=on?'✓ 選択中':'＋ 追加';
      }
    }
    function populate() {
      const adult=role==='保護者';
      search.placeholder=adult?'保護者名・子どもの名前・家庭名':'子どもの名前・家庭名';
      search.setAttribute('aria-label',search.placeholder+'で検索');
      results.replaceChildren();
      const query=normalize(search.value);
      for (const p of adult?adults:kids) {
        if (!normalize([p.name,p.family,p.children].join(' ')).includes(query)) continue;
        const b=button('',()=>toggle(p.id));
        b.dataset.person=p.id;
        const name=el('span',p.name);
        const hint=[p.family,p.children].filter(Boolean).join(' ／ ');
        if (hint) name.append(el('small',hint));
        b.append(name,el('span')); results.append(b);
      }
      if (!results.childElementCount) results.append(el('p','該当する'+role+'がいません。','muted'));
      results.scrollTop=0;
      showSelected();
    }
    search.addEventListener('input',populate);
    const other=el('details');
    other.open=!!item['担当自由入力'];
    other.append(el('summary','名簿にない人を記入'),field('名前（個人カードには反映されません）',item['担当自由入力'],v=>set('担当自由入力',v)));
    box.append(summary,current,el('p','複数選べます。公開後、選んだ人の本番案内に担当が表示されます。','muted'),tabs,search,results,other);
    populate();
    return box;
  }
  function timelineEditor(item, redraw, refreshOverview = () => {}) {
    const row = el('article', undefined, 'timeline-item'); const set = (key, value, refresh = false) => { item[key] = value; mark('timelineItems', timelineKey(item)); if (refresh) redraw(); else refreshOverview(); };
    const remove = el('details',undefined,'plan-fold plan-delete');
    remove.append(el('summary','この項目の削除'), button('項目を削除',async () => {
      if (!await askAction('この項目を削除しますか？',['下書き保存後に反映されます。'],[item['内容'] || '内容未入力'],'削除する',true)) return;
      item['有効'] = false; mark('timelineItems',timelineKey(item)); redraw();
    },undefined,'danger'));
    const isDay = item.scope !== 'ステージ進行';
    const stage = BandShared.readStage(item);
    const when = el('div',undefined,'item-when');
    const day = el('div');
    day.append(el('strong','いつ'),pills([['前日','前日'],['当日','当日']],item['日区分'],v=>set('日区分',v),'いつ'));
    const time = sessionTime('時刻（任意）',item['時刻'],v=>set('時刻',v),true);
    time.querySelector('input').placeholder='例 930';
    when.append(day,time);
    row.append(when,el('p',isDay
      ? '時刻順に並びます。空欄は未定として、その日の最後に表示します。'
      : '曲順は「曲・MC」の一覧で「並べ替え」から変更できます。','muted item-order-note'));
    const advanced=el('details',undefined,'item-settings');
    advanced.append(el('summary',isDay?'種類・表示先を変更':'種類・表示先・場所を変更'));
    const kind=el('label','項目の種類');
    const kindSelect=el('select');
    for (const [key,label] of [['予定','予定'],['曲','曲'],['MC','MC'],['転換','転換（舞台の準備・入れ替え）'],['その他','その他']]) {
      kindSelect.add(new Option(label,key,false,key===item['種別']));
    }
    kindSelect.onchange=()=>{
      if (!time.querySelector('input').reportValidity()) { kindSelect.value=item['種別']; return; }
      set('種別',kindSelect.value,true);
    };
    kind.append(kindSelect);
    const destination=isDay?'曲・MC':'当日の流れ';
    const move=button('「'+destination+'」に移す',()=>{
      if (!time.querySelector('input').reportValidity()) return;
      set('scope',isDay?'ステージ進行':'当日進行',true);
    });
    advanced.append(kind,el('p',isDay
      ? '表示先は「当日の流れ」です。曲順や台本に入れるときだけ移します。'
      : '表示先は「曲・MC」です。集合や移動の予定は「当日の流れ」に移せます。','muted'),move);
    if (isDay) advanced.append(el('p','同じ時刻の予定は、一覧の「並べ替え」で順番を変えられます。','muted'));
    row.append(field(item['種別']==='曲'?'曲名':item['種別']==='MC'?'MCの台本（全文）':'内容', SantaLines.mapText(item,item['内容']), value=>set('内容',SantaLines.mapText(item,value,true)),'textarea'));
    const editPlace = (value, refresh = false) => {
      stage.placeText = value;
      if (!value.trim() && window.WinterSample && item['予定ID'] === window.WinterSample.extraId) item['場所ID'] = '';
      set('stageJSON', JSON.stringify(stage), refresh);
    };
    const place = field('場所（空欄は未定）', BandShared.timelinePlace(item, data.masters.places), value => editPlace(value));
    place.querySelector('input').maxLength = 200;
    place.querySelector('input').placeholder = '会場名・会場内の具体的な位置';
    (isDay ? row : advanced).append(place);
    const suggestions = el('details'); suggestions.append(el('summary', '場所の候補から入力'));
    suggestions.append(picker('入力補助', placeOptions(item['場所ID']), '', value => {
      editPlace(data.masters.places.find(p => p['場所ID'] === value)?.['名称'] || '', true);
    }, '未定'));
    (isDay ? row : advanced).append(suggestions);
    const people = assignmentEditor(item,set);
    const notes = el('details'); notes.append(el('summary','持ち物・注意点'));
    const mc = !isDay && item['種別']==='MC';
    if (mc) row.append(mcSettings(item,stage,refreshOverview));
    else if (!isDay) row.append(stageEditor(item,stage,redraw,refreshOverview));
    notes.append(field('持ち物', item['持ち物'], value => set('持ち物', value)), field('注意点', item['注意点'], value => set('注意点', value), 'textarea'));
    if (mc) {
      const options=el('details',undefined,'mc-extra');
      options.append(el('summary','その他の設定'),people,notes,advanced);
      row.append(options,remove);
    } else row.append(people,notes,advanced,remove);
    for (const section of [advanced, people, notes, suggestions]) {
      const key = item['項目ID'] + '-' + (section===people?'担当者':section.firstChild.textContent);
      section.open = stageDetailsOpen.get(key) || false;
      section.addEventListener('toggle', () => { if (section.isConnected) stageDetailsOpen.set(key,section.open); });
    }
    return row;
  }
  function stageChoices() { return [...active('guardians').map(p=>[p['保護者ID'],p['表示名']]),...sortedMembers().map(p=>[p['子どもID'],p['氏名']])]; }
  function stageDisplay(item) {
    const stage=BandShared.readStage(item);const choices=stageChoices();const name=id=>SantaLines.name(item,choices.find(([key])=>key===id)?.[1] || '',id);
    return {id:item['項目ID'],sessionId:item['予定ID'],day:item['日区分'],order:item['並び順'],kind:item['種別'],title:SantaLines.mapText(item,item['内容']),stage:{speakerNames:stage.speakers.map(name).filter(Boolean),prepareNames:stage.prepare.map(name).filter(Boolean),microphones:stage.microphones.map(m=>({label:m.label,fromName:name(m.from),toName:name(m.to)})),layoutId:stage.layoutId,changes:stage.changes}};
  }
  const stageDetailsOpen = new Map();
  function mcPeople(stage,key,save,item) {
    const box=el('div',undefined,'mc-people');
    const speaker=key==='speakers';
    const label=speaker?'話す人':'次の曲を準備する人';
    const names=[...sortedMembers().map(m=>[m['子どもID'],SantaLines.name(item,m['氏名'],m['子どもID'])]),
      ...active('guardians').map(g=>[g['保護者ID'],'保護者：'+g['表示名']])];
    function draw(extra=false) {
      box.replaceChildren();
      const ids=stage[key];
      const slots=extra||!ids.length?[...ids,'']:ids;
      slots.forEach((id,i)=>{
        const options=names.filter(([value])=>value===id || !ids.includes(value));
        const control=guardianSelect(label+(slots.length>1?' '+(i+1):''),options,id,value=>{
          if (value) ids[i]=value; else ids.splice(i,1);
          save(); draw();
        });
        const select=control.querySelector('select');
        select.options[0].textContent=id?'担当を外す':'名前を選択';
        box.append(control);
      });
      if (ids.length && ids.length<names.length) box.append(button(extra?'追加をやめる':'＋ もう1人',()=>{
        draw(!extra);
        if (!extra) box.querySelector('label:last-of-type select')?.focus();
      },undefined,'mc-add-person'));
    }
    draw();
    return box;
  }
  function mcSettings(item,stage,refreshOverview) {
    const box=el('section',undefined,'mc-settings');
    const choices=stageChoices().map(([id,label])=>[id,SantaLines.name(item,label,id)]);
    const name=id=>choices.find(([key])=>key===id)?.[1] || '未定';
    const micPanel=el('details');
    const title=el('summary');
    const list=el('div');
    const warning=el('p',undefined,'mc-warning');
    warning.setAttribute('role','status');
    function update() {
      const mics=stage.microphones;
      const first=mics[0];
      title.textContent='マイクの受け渡し'+(first?'　'+name(first.from)+' → '+name(first.to)+(mics.length>1?' ほか'+(mics.length-1)+'件':''):'（任意）');
      warning.textContent=mics.some(m=>m.from && m.from===m.to)?'渡す人と受け取る人が同じです。':
        stage.speakers.length && mics.length && !mics.some(m=>stage.speakers.includes(m.to))?'話す人とマイクを受け取る人が違います。受け渡しを確認してください。':'';
    }
    function save() {
      item.stageJSON=JSON.stringify(stage);
      mark('timelineItems',timelineKey(item));
      update();refreshOverview();
    }
    function drawMics() {
      list.replaceChildren();
      stage.microphones.forEach((mic,i)=>{
        const group=el('div',undefined,'mc-transfer');
        const pair=el('div',undefined,'mc-direction');
        pair.append(guardianSelect('渡す人',choices,mic.from,v=>{mic.from=v;save();}),
          el('span','→'),guardianSelect('受け取る人',choices,mic.to,v=>{mic.to=v;save();}));
        const controls=el('div',undefined,'mc-transfer-actions');
        const label=field('マイク名（任意）',mic.label,v=>{mic.label=v;save();});
        label.querySelector('input').placeholder='例：マイク1';
        controls.append(label,button('この行を外す',()=>{
          stage.microphones.splice(i,1);save();drawMics();
        },undefined,'danger'));
        group.append(pair,controls);list.append(group);
      });
    }
    function add() {
      stage.microphones.push({label:'',from:'',to:stage.speakers.length===1?stage.speakers[0]:''});
      save();drawMics();
      list.lastChild.querySelector('select').focus();
    }
    const speakers=mcPeople(stage,'speakers',save,item);
    box.append(speakers,el('small','選んだ人の個人カードに台本が表示されます。','muted'));
    micPanel.append(title,el('p','話す人が1人なら、追加時に受け取る人の欄に入ります。','muted'),list,button('＋ 受け渡しを追加',add));
    drawMics();update();
    const prep=el('details');
    const prepTitle=el('summary');
    function describePrep(){
      prepTitle.textContent='MC中に次の曲を準備する人'+(stage.prepare.length?'　'+stage.prepare.map(name).join('・'):'（任意）');
    }
    describePrep();
    prep.append(prepTitle,el('p','演奏の準備を始めてほしい人を選ぶと、個人カードに「次の準備」と表示されます。','muted'),
      mcPeople(stage,'prepare',()=>{save();describePrep();},item));
    box.append(micPanel,warning,prep);
    if (stage.layoutId || stage.changes) {
      const legacy=el('details');
      legacy.append(el('summary','登録済みの配置・持ち替え'),
        guardianSelect('配置図',data.layouts.filter(l=>l.sessionId===item['予定ID'] && l.active!==false).map(l=>[l.id,l.name]),stage.layoutId,v=>{stage.layoutId=v;save();}),
        field('持ち替え',stage.changes,v=>{stage.changes=v;save();},'textarea'));
      box.append(legacy);
    }
    return box;
  }
  function stageEditor(item, stage, redraw, refreshOverview) {
    const box=el('section',undefined,'stage-editor');
    const save=(redrawNow=false)=>{item.stageJSON=JSON.stringify(stage);mark('timelineItems',timelineKey(item));if(redrawNow)redraw();else refreshOverview();};const choices=stageChoices().map(([id,label])=>[id,SantaLines.name(item,label,id)]);
    function multi(label,key){const details=el('details');details.append(el('summary',`${label}：${stage[key].map(id=>choices.find(([p])=>p===id)?.[1] || '参照先を確認').join('・') || '未指定'}`));details.append(guardianSelect(label+'を追加',choices.filter(([id])=>!stage[key].includes(id)),'',id=>{if(id){stage[key].push(id);save(true);}}));stage[key].forEach(id=>details.append(button(`${choices.find(([p])=>p===id)?.[1] || '旧担当'}を外す`,()=>{stage[key]=stage[key].filter(p=>p!==id);save(true);})));return details;}

    const speakers=multi('話す担当','speakers');if(item['種別']==='MC')box.append(speakers);box.append(multi('次の準備担当','prepare'));
    const mics=el('div',undefined,'microphone-editor');
    stage.microphones.forEach((mic,index)=>{const detail=el('details');detail.append(el('summary',`${index+1}. ${mic.label || '呼び名未指定'}：${choices.find(([id])=>id===mic.from)?.[1] || '渡す人未指定'} → ${choices.find(([id])=>id===mic.to)?.[1] || '受け取る人未指定'}`));detail.append(field('マイクの呼び名（任意）',mic.label,v=>{mic.label=v;save();}),guardianSelect('渡す人',choices,mic.from,v=>{mic.from=v;save(true);}),guardianSelect('受け取る人',choices,mic.to,v=>{mic.to=v;save(true);}),button('この受け渡しを削除',()=>{stage.microphones.splice(index,1);save(true);},undefined,'danger'));mics.append(detail);});
    mics.append(button('マイク受け渡しを追加',()=>{stage.microphones.push({label:'',from:'',to:''});save(true);}));if(item['種別']==='MC'){const handoff=el('details');handoff.append(el('summary','マイクの受け渡し（'+stage.microphones.length+'件）'),mics);box.append(handoff);}else{const optional=el('details');optional.append(el('summary','話す担当・マイク（必要な場合）'),speakers,mics);box.append(optional);}
    const changes=el('div');changes.append(picker('この曲の配置図',data.layouts.filter(l=>l.sessionId===item['予定ID'] && l.active!==false).map(l=>[l.id,l.name]),stage.layoutId,v=>{stage.layoutId=v;save();}),field('持替・配置変更（変更なしも入力可）',stage.changes,v=>{stage.changes=v;save();},'textarea'));const configuration=el('details');configuration.append(el('summary','配置図・楽器の持ち替え'),changes);box.append(configuration);box.querySelectorAll('details').forEach((detail,index)=>{const key=item['項目ID']+'-'+index;detail.open=stageDetailsOpen.get(key)||false;detail.addEventListener('toggle',()=>{if(detail.isConnected)stageDetailsOpen.set(key,detail.open);});});return box;
  }
  function renderReferences() {
    const panel = $('panel'); const references = data.references || {};
    if (references.status !== 'ready') { panel.append(referenceImportCard()); return; }
    const backup = el('details', undefined, 'tools');
    backup.append(el('summary', 'ガイド・本番候補のバックアップ'), referenceBackup());
    panel.append(referenceGuideEditor(references.guide?.items || []), backup);
  }
  function referenceImportCard() {
    const card = el('section', undefined, 'card'); card.append(el('h2', '当番ガイドと年間本番候補'));
    card.append(el('p', 'この端末に見本を追加して編集できます。実際の資料には接続しません。'));
    card.append(button('見本を追加', () => run(async () => { if (hasChanges()) throw new Error('未保存の変更があります。先に保存してから取り込んでください。'); await api.request('admin_import_references'); await load(); }, '見本を追加しました。内容を確認・編集できます。'), undefined, 'primary'));
    return card;
  }
  function referenceGuideEditor(items) {
    const card = el('section', undefined, 'card'); card.append(el('h2', '当番ガイド'));
    card.append(el('p', '項目を開いて編集します。空欄で保存した項目は非表示になります。', 'muted'));
    const list = el('div');
    const appendItem = (item, open = false) => {
      const row = el('details', undefined, 'guide-row');
      const summary = el('summary');
      const refresh = () => {
        summary.replaceChildren(el('small', item.type || '本文'), el('span', item.content || '内容を入力'));
      };
      const set = (key, value) => { item[key] = value; mark('guideItems', guideKey(item)); refresh(); };
      refresh(); row.open = open;
      row.append(summary, pills([['本文', '本文'], ['見出し', '見出し'], ['手順', '手順']], item.type || '本文', value => set('type', value), '項目の種類'),
        field('内容', item.content, value => set('content', value), 'textarea'));
      list.append(row);
      if (open) row.querySelector('textarea').focus();
    };
    items.filter(item => item.active !== false).sort((a, b) => Number(a.order) - Number(b.order)).forEach(item => appendItem(item));
    card.append(list, button('項目を追加', () => {
      const item = { id: 'GI-' + crypto.randomUUID(), type: '手順', section: '追加', order: Math.max(0, ...items.map(row => Number(row.order) || 0)) + 1, content: '', active: true };
      items.push(item); mark('guideItems', guideKey(item)); appendItem(item, true);
    }));
    return card;
  }
  function referenceEventEditor(events) {
    const card = el('section', undefined, 'card'); card.append(el('h2', '年間本番候補'), el('p', '連絡先は管理者だけに保存・表示されます。実施が決まった本番は「予定・当番」で当月の予定として追加します。', 'muted'));
    const list = el('div');
    const draw = () => {
      list.replaceChildren();
      events.filter(event => event.active !== false).sort((a, b) => Number(a.order) - Number(b.order)).forEach(event => {
        const details = document.createElement('details'); details.className = 'slot'; const summary = document.createElement('summary'); summary.textContent = `${event.month || '月未定'} · ${event.name || '本番名未入力'}　${event.schedule || ''}`; details.append(summary);
        const body = el('div'); const set = (key, value) => { event[key] = value; mark('annualEvents', annualEventKey(event)); };
        const fields = [['本番名', 'name'], ['月', 'month'], ['日程の目安', 'schedule'], ['場所', 'venue'], ['演奏時間', 'duration'], ['楽器運び', 'transport'], ['演奏できる楽器', 'instruments'], ['連絡先（管理者のみ）', 'contact'], ['事前打合せ', 'meeting']];
        const grid = el('div', undefined, 'grid'); fields.forEach(([label, key]) => grid.append(field(label, event[key], value => set(key, value)))); body.append(grid, field('その他・注意事項', event.notes, value => set('notes', value), 'textarea'));
        body.append(button('候補から外す', () => { event.active = false; mark('annualEvents', annualEventKey(event)); draw(); }, undefined, 'danger')); details.append(body); list.append(details);
      });
    };
    draw();
    card.append(list, button('本番候補を追加', () => { const event = { id: `AEC-${crypto.randomUUID()}`, order: Math.max(0, ...events.map(row => Number(row.order) || 0)) + 1, month: '', name: '', schedule: '', venue: '', duration: '', transport: '', instruments: '', contact: '', meeting: '', notes: '', active: true }; events.push(event); mark('annualEvents', annualEventKey(event)); draw(); }));
    return card;
  }
  function referenceBackup() {
    const card = el('section', undefined, 'card'); card.append(el('h2', '保存・バックアップ'));
    card.append(el('p', '「変更を保存」でこのブラウザーに保存します。さらに現在の内容を1件のバックアップとして保存できます。', 'muted'));
    card.append(button('いまバックアップを作成', () => run(async () => { if (hasChanges()) throw new Error('未保存の変更があります。先に保存してからバックアップを作成してください。'); await api.request('admin_backup_references'); }, '現在のガイド・本番候補をバックアップしました。'))); return card;
  }
  function renderPublish() {
    if (!requireMonth()) return;
    const panel = $('panel'), card = el('section',undefined,'card');
    const all = sessions(), drafts = unpublished(), items = missing();
    card.append(el('h2',monthName() + 'の共有日程'),
      el('p',window.WinterSample ? '新しい予定は下書きでも出欠を集められます。公開済みの予定は、再公開するまで変更前の内容が表示されます。' : '下書きのまま出欠を集められます。予定や当番が決まったら、先生・保護者の共有日程に月単位で公開します。','muted'));
    if (!data.shared) card.append(el('p','現在の公開状況を確認できません。再読み込みしてください。','warning'));
    else if (!all.length) card.append(el('p','公開する予定がありません。'));
    else if (hasChanges()) card.append(el('p','未保存の変更があります。先に画面の保存ボタンで保存してください。','warning'));
    else if (!drafts.length) card.append(el('p','全' + all.length + '件を公開中です。','success'));
    else {
      card.append(el('p',window.WinterSample ? '未公開の変更は'+drafts.length+'件です。今月の全'+all.length+'件をまとめて公開します。' : '下書き ' + drafts.length + '件を含む全' + all.length + '件が共有日程に表示されます。'));
      if (window.WinterSample) {
        const deadline = currentMonth()?.['保護者入力締切'];
        card.append(el('p','出欠の締切　'+(deadline || '設定なし')),
          button('締切を設定する',()=>{ tab='deadline'; render(); $('panel').scrollIntoView(); }));
        card.append(el('h3','公開する予定'));
        for (const s of all.filter(s=>!drafts.includes(s))) card.append(el('p',sessionLabel(s)+'　変更なし','muted'));
      }
      for (const s of drafts) card.append(button(sessionLabel(s) + (revised(s) ? '　前回版を差し替え' : window.WinterSample ? '　新規公開' : '') + '　編集 ›',() => editSession(s, 'edit'),undefined,'draft-link'));
    }
    if (items.length) {
      card.append(el('h3','公開するには次の項目を設定してください'));
      const list = el('ul',undefined,'error');
      items.forEach(item => list.append(el('li',item))); card.append(list);
    }
    if (data.shared && all.length && !hasChanges()) {
      const site=data.siteMonths && window.calendarEditor(card,all,data.events,data.siteMonths.find(m=>m.month===monthId)?.rows,!!window.WinterSample);
      const publish = button(!drafts?'掲載内容を更新する':window.WinterSample ? Number(monthId.slice(-2))+'月の全'+all.length+'件を公開する' : '公開する予定を確認',async () => {
        const review=site?.();
        if(review?.website.some(c=>'title' in c && !c.title)){message('公開する本番名を入力してください。',true);return;}
        if (!await askAction(monthName() + 'を公開しますか？',
          [(window.WinterSample && drafts.some(revised) ? '変更前の内容が新しい内容に切り替わります。' : '')+'この月の全' + all.length + '件が対象です。以下の下書き' + drafts.length + '件も共有日程に表示されます。'],
          [...drafts.map(sessionLabel),...(review?.lines||[])],'全' + all.length + '件を公開')) return;
        await run(async () => {
          await api.request('admin_publish_month',{monthId,website:review?.website}); await load();
          showResult(monthName() + 'の' + all.length + '件を公開しました。「公開済みの日程を見る」で確認できます。');
        },'');
      },undefined,'primary');
      publish.id = 'publish-month'; card.append(publish);
    }
    card.append(el('p','プレビューではこのブラウザー内だけに反映されます。通知は送信されません。','muted'));
    panel.append(card);
    const shared = el('details', undefined, 'card');
    shared.append(el('summary', '公開済みの日程を見る'));
    const content = el('div'); shared.append(content); if (data.shared) BandShared.render(content, data.shared, monthId); else content.append(el('p', '最新の公開状態を確認できていません。変更を保存し直すか、再読み込みしてください。', 'warning')); panel.append(shared);
  }
  async function saveChanges() {
    if (sessionAddDraft) throw new Error('入力中の日程があります。「追加する」か「キャンセル」を選んでから保存してください。');
    if (hasPendingFamily()) throw new Error('入力中の家庭があります。名簿で「家庭を追加」を押して一覧に追加するか、入力をキャンセルしてから保存してください。');
    if (newMonthIds.has(monthId)) { await api.request('admin_create_month', { monthId, generateSaturdays: false, teacherDeadline: '', parentDeadline: deadlineDraft?.parentDeadline || '' }); newMonthIds.delete(monthId); monthDirty = false; }
    if (monthDirty) { await api.request('admin_save_month', { monthId, ...deadlineDraft }); monthDirty = false; }
    if (rosterDirty) { await api.request('admin_save_roster', { records: rosterDraft }); rosterDirty = false; }
    const actions = [
      ['instruments', 'admin_save_instruments', row => row['楽器ID'], rows => rows],
      ['teachers', 'admin_save_teachers', rosterKeys.teachers, rows => rows],
      ['sessions', 'admin_save_sessions', s => s['予定ID'], rows => rows],
      ['selfPractice', 'admin_save_selfpractice', s => s['予定ID'], rows => rows],
      ['dutyAssignments', 'admin_save_duty_assignments', dutyKey, rows => rows],
      ['events', 'admin_save_event', eventKey, rows => rows],
      ['layouts', 'admin_save_layouts', row => row.id, rows => rows],
      ['timelineItems', 'admin_save_timeline_items', timelineKey, rows => rows],
      ['guideItems', 'admin_save_guide_items', guideKey, rows => rows.map(item => ({ '項目ID': item.id, '種別': item.type, '区分': item.section, '並び順': item.order, '内容': item.content, '有効': item.active !== false && String(item.content || '').trim() !== '' }))],
      ['annualEvents', 'admin_save_annual_event_candidates', annualEventKey, rows => rows.map(event => ({ '候補ID': event.id, '並び順': event.order, '月': event.month, '本番名': event.name, '日程': event.schedule, '場所': event.venue, '演奏時間': event.duration, '楽器運び': event.transport, '演奏できる楽器': event.instruments, '連絡先': event.contact, '事前打ち合わせ': event.meeting, 'その他': event.notes, '有効': event.active !== false }))],
      ['teacherAvailability', 'admin_save_teacher_availability', availabilityKey, rows => rows.filter(r => {
        const s = data.sessions.find(s => s['予定ID'] === r['予定ID']); return slots(s).some(([, label]) => label === r['枠']);
      }).map(r => ({ teacherId: r['先生ID'], sessionId: r['予定ID'], slot: r['枠'], availability: r['可否'] }))]
    ];
    for (const [collection, action, key, transform] of actions) {
      if (!dirty[collection].size) continue;
      const source = collection === 'teachers' ? data.masters.teachers : collection === 'guideItems' ? (data.references?.guide?.items || []) : collection === 'annualEvents' ? (data.references?.annualEvents || []) : data[collection];
      const records = transform(source.filter(r => dirty[collection].has(key(r))));
      if (records.length && collection==='layouts' && data.pendingWinterBase) {
        await api.request(action,{records,winterBase:data.pendingWinterBase});
        delete data.pendingWinterBase;
      } else if (records.length) await api.request(action, { records });
      if (collection === 'sessions') records.forEach(row => { newSessionIds.delete(row['予定ID']); savedSessions.set(row['予定ID'], { ...row }); });
      if (collection === 'timelineItems') records.forEach(row => savedTimelinePlaces.set(row['項目ID'], row['場所ID'] || ''));
      dirty[collection].clear();
      if (collection === 'sessions' && ['plan', 'schedule'].includes(tab)) render();
    }
    // 保存と公開は別操作。保存後に最新の下書きを一度読み直す。
    await load();
  }
  $('go-publish').addEventListener('click', () => { selectedPlan = null; tab = 'publish'; render(); $('panel').scrollIntoView(); });
  $('save').addEventListener('click', requestSave);
  $('reload').addEventListener('click', () => { if (!hasChanges() || confirm('未保存の変更を破棄して再読み込みしますか？')) run(load, '最新の状態を読み込みました。'); });
  $('forget').addEventListener('click', () => { if (!hasChanges() || confirm('未保存の変更を破棄して認証を解除しますか？')) { api.forget(); data = undefined; $('panel').replaceChildren(); $('workspace').hidden = true; message('認証を解除しました。再度利用するには管理者の招待URLから開いてください。'); } });
  $('connect').addEventListener('click', () => run(async () => { api.configure($('api-url').value.trim()); await load(); }, '接続しました。'));
  window.addEventListener('beforeunload', e => { if (hasChanges() || reviewDrafts.size) { e.preventDefault(); e.returnValue = ''; } });
  if (!api.hasToken) message('管理者の招待URL（admin.html?a=…）から開いてください。', true);
  else if (!api.endpoint) { $('connection').hidden = false; message('初回の接続先を設定してください。'); }
  else run(load, window.WinterSample ? '' : '読み込みました。');
  if (window.WinterSample) window.WinterSample.openDeadline=()=>{ tab="deadline"; render(); };
  if (window.WinterSample) window.WinterSample.homeData=()=>({
    monthId, data, sessions:data.sessions.filter(s=>s['月ID']===monthId),
    summary:s=>participationSummary(s,data)
  });
})();
