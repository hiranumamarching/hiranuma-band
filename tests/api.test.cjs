const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../app/api.js'), 'utf8');
function setup(search = '?a=DUMMY001') {
  const storage = new Map(); const requests = []; let replaced;
  const context = vm.createContext({ window: {}, crypto: require("node:crypto").webcrypto, URL, AbortController, setTimeout, clearTimeout,
    location: { href: `https://example.invalid/app/admin.html${search}` }, history: { replaceState: (a,b,url) => { replaced = url; } },
    localStorage: { getItem: key => storage.get(key), setItem: (key,value) => storage.set(key,value), removeItem: key => storage.delete(key) },
    fetch: async (url, options) => { requests.push({ url, options }); return { ok: true, json: async () => ({ ok: true, data: { sessions: [], _protocol: 1, _revision: '0' } }) }; }
  });
  vm.runInContext(source, context);
  return { context, storage, requests, get replaced() { return replaced; }, create: role => context.window.BandAPI.create(role) };
}
test('招待トークンをURLに残して再訪・認証解除', () => {
  const h=setup('?a=DUMMY001&view=month'); const api=h.create('a'); assert.equal(h.replaced,undefined); assert(api.hasToken); assert.equal(h.storage.get('hiranuma.app.token.a'),'DUMMY001');
  h.context.location.href='https://example.invalid/app/admin.html'; const again=h.create('a'); assert(again.hasToken); again.forget(); assert(!h.create('a').hasToken);
});
test('接続先をGASのexecだけに限定・トークンはPOST本文に送信', async () => {
  const h=setup(); const api=h.create('a');
  for(const url of ['https://example.invalid/macros/s/DUMMY/exec','http://script.google.com/macros/s/DUMMY/exec','https://script.google.com/macros/s/DUMMY/dev','https://script.google.com/macros/s/DUMMY/exec?a=DUMMY001']) assert.throws(()=>api.configure(url),/exec/);
  api.configure('https://script.google.com/macros/s/DUMMY/exec'); await api.request('admin_bootstrap',{a:'OVERRIDE'});
  const request=h.requests[0]; assert(!request.url.includes('DUMMY001')); assert.equal(request.options.method,'POST'); assert.equal(request.options.credentials,'omit'); assert.equal(JSON.parse(request.options.body).a,'DUMMY001'); assert.equal(request.options.headers['Content-Type'],'text/plain;charset=UTF-8');
});
test('トークンなしで通信しない・API拒否を呼び出し側に通知', async () => {
  const h=setup(''); const api=h.create('a'); api.configure('https://script.google.com/macros/s/DUMMY/exec'); await assert.rejects(api.request('admin_bootstrap'),/招待URL/); assert.equal(h.requests.length,0);
  h.context.location.href='https://example.invalid/app/admin.html?a=DUMMY001'; const authorized=h.create('a'); h.context.fetch=async()=>({ok:true,json:async()=>({ok:false,error:'unauthorized',message:'招待URLが無効です。'})}); await assert.rejects(authorized.request('admin_bootstrap'),error=>error.code==='unauthorized');
});
test('端末ストレージが禁止されても招待URLから今回の利用が可能', () => {
  const h=setup(); h.context.localStorage={getItem(){throw Error('denied');},setItem(){throw Error('denied');},removeItem(){throw Error('denied');}}; const api=h.create('a'); assert(api.hasToken); api.configure('https://script.google.com/macros/s/DUMMY/exec'); assert(api.endpoint);
});

// 実際のブラウザー用APIとGASの間で、通信だけをローカルの架空DBに差し替える。
const { createHarness } = require('./gas-harness.cjs');
function database() {
  const db = createHarness();
  db.context.setupBandDatabase();
  return db;
}
function client(db, role = 'a', index = 0) {
  const token = role === 'a' ? db.properties.get('ADMIN_TOKEN') :
    db.context.readTable_(role === 'k' ? 'm_households' : 'm_teachers')[index]['招待トークン'];
  const h = setup('?' + role + '=' + token);
  const api = h.create(role);
  api.configure('https://script.google.com/macros/s/DUMMY/exec');
  const sent = [];
  let loseResponse = false;
  h.context.fetch = async (_, options) => {
    const body = JSON.parse(options.body);
    sent.push(body);
    const result = db.rawPost(body);
    if (loseResponse) {
      loseResponse = false;
      throw new Error('応答途絶');
    }
    return { ok: true, json: async () => result };
  };
  return { api, sent, loseNextResponse() { loseResponse = true; } };
}

test('旧形式の保存リクエストと版情報のない応答を拒否する', async () => {
  const db = database();
  const before = db.writes;
  const rejected = db.rawPost({ action: 'admin_save_place', name: '架空会場', a: db.properties.get('ADMIN_TOKEN') });
  assert.equal(rejected.error, 'upgrade_required');
  assert.equal(db.writes, before);
  assert.equal(db.locked, false);
  const h = setup();
  h.context.fetch = async () => ({ ok: true, json: async () => ({ ok: true, data: {} }) });
  await assert.rejects(h.create('a').request('admin_bootstrap'), { code: 'upgrade_required' });
});

test('同じ版を開いた2端末の後発保存を拒否し、再読込後の再編集を受け付ける', async () => {
  const db = database();
  const first = client(db), second = client(db);
  const initial = await first.api.request('admin_bootstrap');
  assert.equal((await second.api.request('admin_bootstrap'))._revision, initial._revision);
  const saved = await first.api.request('admin_save_place', { name: '架空会場A' });
  assert.notEqual(saved._revision, initial._revision);
  const before = db.writes;
  await assert.rejects(second.api.request('admin_save_place', { name: '架空会場B' }), { code: 'conflict' });
  assert.equal(db.writes, before);
  assert.equal(db.locked, false);
  const latest = await second.api.request('admin_bootstrap');
  assert.equal(latest._revision, saved._revision);
  second.api.acceptRevision(latest._revision);
  await second.api.request('admin_save_place', { name: '架空会場B' });
  const places = (await first.api.request('admin_bootstrap')).masters.places;
  assert.deepEqual(places.slice(-2).map(p => p['名称']), ['架空会場A', '架空会場B']);
});

test('保存後の応答途絶では同じ送信番号で再送し、二重登録を防ぐ', async () => {
  const db = database();
  const c = client(db);
  const action = 'admin_save_place', payload = { name: '架空会場A' };
  await assert.rejects(c.api.request(action, payload), /読み込んで/);
  assert.equal(c.sent.length, 0);
  await c.api.request('admin_bootstrap');
  c.loseNextResponse();
  await assert.rejects(c.api.request(action, payload), /応答途絶/);
  const before = db.writes;
  await assert.rejects(c.api.request(action, { name: '架空会場B' }), { code: 'recovery_required' });
  assert.equal(c.sent.length, 2);
  const result = await c.api.request(action, payload);
  assert.deepEqual(c.sent[1], c.sent[2]);
  assert.equal(result.place['名称'], payload.name);
  assert.equal(db.rawPost({ ...c.sent[1], name: '別の内容' }).error, 'conflict');
  assert.equal(db.writes, before);
  await c.api.request(action, { name: '架空会場B' });
  assert.equal(c.sent[3].expectedRevision, result._revision);
  assert.notEqual(c.sent[3].requestId, c.sent[1].requestId);
  assert.equal(db.locked, false);
});

test('運用版の3画面は同梱のスクリプト・スタイルを使い、プレビュー用APIを読み込まない', () => {
  for (const name of ['admin','teacher','parent']) {
    const html = fs.readFileSync(path.join(__dirname, '../app', name + '.html'), 'utf8');
    const assets = [...html.matchAll(/(?:src|href)="([^"?]+)(?:\?[^"]*)?"/g)].map(match => match[1]);
    for (const asset of assets) {
      assert.doesNotMatch(asset, /preview/);
      assert(fs.existsSync(path.join(__dirname, '../app', asset)), asset);
    }
    assert(assets.includes('api.js'));
    assert(assets.indexOf('api.js') < assets.indexOf(name + '.js'));
    if (name === 'admin') {
      assert(assets.includes('participation.js'));
      assert(assets.indexOf('participation.js') < assets.indexOf('admin.js'));
    }
  }
});

test('運用版：先生・保護者の回答を共有DBから集計し、割当後の下書きと再公開を区別する', async () => {
  const db = database();
  const teacher = client(db,'t').api;
  const { sessions } = await teacher.request('teacher_bootstrap');
  const sessionId = sessions[0]['予定ID'], monthId = sessions[0]['月ID'];
  await teacher.request('save_teacher_availability', { records: [{ sessionId, slot:'午前', availability:'○' }] });
  const parent = client(db,'k').api;
  const family = await parent.request('parent_bootstrap');
  const guardianId = family.guardians[0]['保護者ID'];
  await parent.request('save_parent_month', {
    attendance: [{ memberId:family.members[0]['子どもID'], sessionId, guardianId, morning:true, afternoon:false }],
    dutyOffers: [{ sessionId, guardianId, morning:true, afternoon:false, available:true }]
  });
  const admin = client(db).api;
  const data = await admin.request('admin_bootstrap');
  const day = row => row['予定ID'] === sessionId;
  assert.equal(data.teacherAvailability.find(day)['可否'], '○');
  const summarize = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../app/participation.js'), 'utf8') + '\nparticipationSummary');
  const before = summarize(data.sessions.find(day), data);
  assert.equal(before.periods[0].present.length, 1);
  assert.equal(before.periods[1].absent.length, 1);
  assert.equal(before.shifts[0].candidates.length, 1);
  assert.equal(before.periods[0].assigned.length, 0);
  await admin.request('admin_publish_month', { monthId });
  assert((await parent.request('parent_bootstrap')).sessions.some(day));
  await admin.request('admin_save_duty_assignments', { records: [
    { '予定ID':sessionId, '役割':'当番', '区分':'午前-test', '保護者ID':guardianId }
  ] });
  const draft = await parent.request('parent_bootstrap');
  assert(!draft.sessions.some(day));
  assert(draft.inputSessions.some(day));
  await admin.request('admin_publish_month', { monthId });
  const published = await parent.request('parent_bootstrap');
  assert(published.sessions.some(day));
  assert.equal(published.dutyAssignments.find(day)['表示名'], family.guardians[0]['表示名']);
  const latest = await admin.request('admin_bootstrap');
  const after = summarize(latest.sessions.find(day), latest);
  assert.equal(after.periods[0].assigned.length, 1);
  assert.equal(after.periods[1].assigned.length, 0);
});

test('家庭の保存後に応答を失っても、同じ回答の再送は出欠・当番を二重記録しない', async () => {
  const db = database();
  const parent = client(db, 'k');
  const data = await parent.api.request('parent_bootstrap');
  const sessionId = data.inputSessions[0]['予定ID'];
  const guardianId = data.guardians[0]['保護者ID'];
  const payload = {
    attendance: data.members.map((m, i) => ({
      sessionId, guardianId, memberId: m['子どもID'], morning: i === 0, afternoon: i !== 0
    })),
    dutyOffers: [{ sessionId, guardianId, morning: true, afternoon: false, available: true }]
  };
  parent.loseNextResponse();
  await assert.rejects(parent.api.request('save_parent_month', payload), /応答途絶/);
  const other = client(db,'k',1).api;
  await other.request('save_parent_month',answer(await other.request('parent_bootstrap')));
  const writes = db.writes;
  await parent.api.request('save_parent_month', payload);
  assert.equal(db.writes, writes);
  assert.deepEqual(parent.sent[1], parent.sent[2]);
  const saved = await parent.api.request('parent_bootstrap');
  assert.equal(saved.attendance.length, data.members.length);
  assert.equal(saved.dutyOffers.length, 1);
  assert.equal(saved.dutyOffers[0]['午前可否'], true);
  assert.equal(saved.dutyOffers[0]['午後可否'], false);
});

test('別家庭の回答後に新しく開いた家庭には他家庭の連絡事項が渡らず、管理者には両方の回答が残る', async () => {
  const db = database();
  const notes = ['架空連絡A', '架空連絡B'];
  for (const [index, note] of notes.entries()) {
    const parent = client(db, 'k', index).api;
    const data = await parent.request('parent_bootstrap');
    assert(!JSON.stringify(data).includes(notes[1-index]));
    await parent.request('save_parent_month', { attendance: [{
      memberId: data.members[0]['子どもID'], sessionId: data.inputSessions[0]['予定ID'],
      guardianId: data.guardians[0]['保護者ID'], morning: true, afternoon: false, note
    }] });
  }
  const admin = client(db).api;
  const saved = await admin.request('admin_bootstrap');
  assert.deepEqual(saved.attendance.map(row => row['連絡事項']).sort(), notes);
  await admin.request('admin_publish_month', { monthId: saved.sessions[0]['月ID'] });
  for (const [index, note] of notes.entries()) {
    const data = await client(db, 'k', index).api.request('parent_bootstrap');
    assert.deepEqual(data.attendance.map(row => row['連絡事項']), [note]);
    assert(!JSON.stringify(data).includes(notes[1-index]));
  }
});

function answer(data, day = 0, morning = true) {
  const sessionId = data.inputSessions[day]['予定ID'];
  const guardianId = data.guardians[0]['保護者ID'];
  return {
    attendance: data.members.map(m => ({sessionId, guardianId, memberId:m['子どもID'], morning, afternoon:!morning, note:'架空連絡'})),
    dutyOffers: [{sessionId, guardianId, morning, afternoon:!morning}]
  };
}

test('同時に開いた先生と別家庭2組の回答を残し、同じ家庭の古い回答は拒否', async () => {
  const db = database();
  const t = client(db,'t').api, a = client(db,'k').api, b = client(db,'k',1).api, other = client(db,'k').api;
  const [teacher, first, second, stale] = await Promise.all([t.request('teacher_bootstrap'), ...[a,b,other].map(c => c.request('parent_bootstrap'))]);
  const sessionId = teacher.sessions[0]['予定ID'];
  await Promise.all([
    t.request('save_teacher_availability',{records:[{sessionId,slot:'午前',availability:'○'}]}),
    a.request('save_parent_month',answer(first)),
    b.request('save_parent_month',answer(second,1))
  ]);
  await assert.rejects(other.request('save_parent_month',answer(stale,0,false)),{code:'conflict'});
  const data = await client(db).api.request('admin_bootstrap');
  assert.equal(data.attendance.length,first.members.length + second.members.length);
  assert.equal(data.dutyOffers.length,2);
  assert.equal(data.teacherAvailability[0]['可否'],'○');
});

test('別の会場の追加は許容し、同じ先生の回答や対象予定の変更後は上書きしない', async () => {
  const db = database();
  const a = client(db,'t').api, b = client(db,'t').api, p = client(db,'k').api;
  const {sessions} = await a.request('teacher_bootstrap');
  await b.request('teacher_bootstrap');
  const family = await p.request('parent_bootstrap');
  db.admin('admin_save_place',{name:'架空会場'});
  const save = (api,availability) => api.request('save_teacher_availability',{records:[{sessionId:sessions[0]['予定ID'],slot:'午前',availability}]});
  await save(a,'○');
  await assert.rejects(save(b,'×'),{code:'conflict'});
  db.admin('admin_save_sessions',{records:[{...sessions[0],'集合':'09:30'}]});
  await assert.rejects(p.request('save_parent_month',answer(family)),{code:'conflict'});
});

test('集合時刻の入力エラーは版を進めず、そのまま修正して再保存できる', async () => {
  const db = database(), c = client(db);
  const data = await c.api.request('admin_bootstrap');
  const save = time => c.api.request('admin_save_sessions',{records:[{...data.sessions[0],'集合':time}]});
  const before = db.writes;
  await assert.rejects(save('11:00'),{code:'invalid_request'});
  assert.equal(db.writes,before);
  assert.equal(db.context.databaseRevision_(),data._revision);
  await save('09:30');
  assert.notEqual(c.sent[1].requestId,c.sent[2].requestId);
  assert.equal(db.admin('admin_bootstrap').sessions[0]['集合'],'09:30');
});

test('出欠だけ書き込んで当番保存に失敗した場合は別家庭の保存後も再送を保留', async () => {
  const db = database(), a = client(db,'k').api, b = client(db,'k',1).api;
  const payload = answer(await a.request('parent_bootstrap'));
  const other = answer(await b.request('parent_bootstrap'));
  const sheet = db.sheets.get('duty_offers'), original = sheet.getRange;
  sheet.getRange = function(...args) {
    const range = original.apply(this,args);
    range.setValues = () => { throw Error('テスト書込障害'); };
    return range;
  };
  await assert.rejects(a.request('save_parent_month',payload),/テスト書込障害/);
  sheet.getRange = original;
  assert.equal(db.context.readTable_('attendance').length,payload.attendance.length);
  await b.request('save_parent_month',other);
  const before = db.writes;
  await assert.rejects(a.request('save_parent_month',payload),{code:'recovery_required'});
  await assert.rejects(a.request('save_parent_month',{...payload,dutyOffers:[]}),{code:'recovery_required'});
  assert.equal(db.writes,before);
});

test('同じ家庭でも別日なら保存でき、複数日のうち1日でも競合すれば全体を保留', async () => {
  const db = database();
  const [first,second,batch] = [0,1,2].map(() => client(db,'k').api);
  const [a,b,c] = await Promise.all([first,second,batch].map(api => api.request('parent_bootstrap')));
  await first.request('save_parent_month',answer(a));
  await second.request('save_parent_month',answer(b,1));
  const before = db.writes;
  await assert.rejects(batch.request('save_parent_month',{
    attendance:answer(c,2).attendance, dutyOffers:answer(c,1,false).dutyOffers
  }),{code:'conflict'});
  assert.equal(db.writes,before);
  assert.equal(db.admin('admin_bootstrap').dutyOffers.length,2);
});

test('保護者が誤った回答を直す間に先生が保存しても修正を送信できる', async () => {
  const db = database(), p = client(db,'k').api, t = client(db,'t').api;
  const data = await p.request('parent_bootstrap');
  const payload = answer(data);
  payload.dutyOffers[0].morning = '誤入力';
  const before = db.writes;
  await assert.rejects(p.request('save_parent_month',payload),{code:'invalid_request'});
  assert.equal(db.writes,before);
  const {sessions} = await t.request('teacher_bootstrap');
  await t.request('save_teacher_availability',{records:[{sessionId:sessions[0]['予定ID'],slot:'午前',availability:'○'}]});
  payload.dutyOffers[0].morning = true;
  await p.request('save_parent_month',payload);
  assert.equal((await p.request('parent_bootstrap')).dutyOffers[0]['午前可否'],true);
});
