const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHarness } = require('./gas-harness.cjs');
function fresh() { const h = createHarness(); h.context.setupBandDatabase(); return h; }
function bootstrap(h) { return h.admin('admin_bootstrap'); }
function selfPractice(h, afternoon = true) {
  const s = bootstrap(h).sessions[0]; s.staffing_am = afternoon ? '先生あり' : '自主練'; s['担当先生ID_am'] = afternoon ? 'T001' : ''; s.staffing_pm = afternoon ? '自主練' : '先生あり'; s['担当先生ID_pm'] = afternoon ? '' : 'T002';
  h.admin('admin_save_sessions', { records: [s] }); return s;
}
function checklist(h, id) { h.admin('admin_save_selfpractice', { records: [{ '予定ID': id, '鍵の担当': 'G001', '中止判断者': 'G002', '緊急連絡先': '架空の連絡窓口', '施設使用申請済': false }] }); }
function assignment(h, id, guardian, division = '主', role = '見守り') { h.admin('admin_save_duty_assignments', { records: [{ '予定ID': id, '役割': role, '区分': division, '保護者ID': guardian }] }); }
function parent(h, id = 'H001') { const household = h.context.readTable_('m_households').find(r => r['家庭ID'] === id); return h.post({ action: 'parent_bootstrap', k: household['招待トークン'] }); }

test('初期化はダミーのみ・再実行は追記しない・集合場所IDを含むsessions18列', () => {
  const h = fresh(); const count = h.writes; h.context.setupBandDatabase(); assert.equal(h.writes, count);
  const columns = h.sheets.get('sessions').rows[0]; assert.equal(columns.length, 18); assert.equal(columns[17], '集合場所ID'); assert(!columns.includes('staffing')); assert(columns.includes('実施有無_am')); assert(columns.includes('担当先生ID_pm'));
  assert.equal(bootstrap(h).masters.teachers.length, 4);
  assert.deepEqual(bootstrap(h).masters.places.map(p => p['名称']), ['平沼小学校']);
  const initial = bootstrap(h).sessions[0]; assert.deepEqual([initial['集合'], initial['開始'], initial['終了'], initial['解散']], ['09:45', '10:00', '15:00', '15:15']);
});

test('場所マスターは平沼小学校だけを初期表示し、任意の場所を追加できる', () => {
  const h = fresh(); const added = h.admin('admin_save_place', { name: '西公会堂' });
  assert.equal(added.place['名称'], '西公会堂');
  assert.deepEqual(bootstrap(h).masters.places.map(p => p['名称']), ['平沼小学校', '西公会堂']);
  assert.throws(() => h.admin('admin_save_place', { name: '西公会堂' }), /既にあります/);
});

test('名簿は家庭単位で追記保存し、保護者・子ども・先生を在籍終了にできる', () => {
  const h = fresh();
  h.admin('admin_save_households', { records: [{ '家庭ID': 'H-NEW', '家庭名': '新しい家庭', '在籍': true }] });
  h.admin('admin_save_guardians', { records: [{ '保護者ID': 'G-NEW', '家庭ID': 'H-NEW', '表示名': '新しい保護者', '対応可能な役割': '当番', '在籍': true }] });
  h.admin('admin_save_members', { records: [{ '子どもID': 'M-NEW', '家庭ID': 'H-NEW', '氏名': '新しいメンバー', '基本担当楽器': 'フルート', '在籍': true }] });
  h.admin('admin_save_teachers', { records: [{ '先生ID': 'T-NEW', '氏名': '新しい先生', '在籍': true }] });
  let masters = bootstrap(h).masters; assert(masters.households.some(row => row['家庭ID'] === 'H-NEW')); assert(masters.guardians.some(row => row['保護者ID'] === 'G-NEW')); assert(masters.members.some(row => row['子どもID'] === 'M-NEW')); assert(masters.teachers.some(row => row['先生ID'] === 'T-NEW'));
  h.admin('admin_save_members', { records: [{ '子どもID': 'M-NEW', '家庭ID': 'H-NEW', '氏名': '新しいメンバー', '基本担当楽器': 'フルート', '在籍': false }] });
  assert.equal(h.context.readTable_('m_members').filter(row => row['子どもID'] === 'M-NEW').at(-1)['在籍'], false);
  assert(!parent(h, 'H001').data.members.some(row => row['子どもID'] === 'M-NEW'));
});

test('招待URL一覧用トークンは管理者だけに返し、保護者データには含めない', () => {
  const h = fresh(); const admin = bootstrap(h); const family = parent(h);
  assert.equal(admin.invites.teachers.length, 4); assert.equal(admin.invites.households.length, 10);
  assert(admin.invites.teachers.every(row => row.token)); assert(admin.invites.households.every(row => row.token));
  assert(!('invites' in family)); assert(!JSON.stringify(family).includes('招待トークン'));
});

test('表形式の名簿保存は学年を追記し、同じ家庭名の追加行を既存家庭へまとめる', () => {
  const h = fresh();
  h.admin('admin_save_roster', { records: [
    { householdId: 'H001', householdName: 'テスト家庭01', guardianId: 'G001', guardianName: '保護者01', guardianRoles: '会計・当番', child1Id: 'M001', child1Name: 'メンバー01', child1Grade: '3年', child2Id: 'M011', child2Name: 'メンバー11', child2Grade: '1年' },
    { householdId: 'H-NEW', householdName: 'テスト家庭01', guardianId: 'G-NEW', guardianName: '保護者01補助', guardianRoles: '当番', child1Name: '', child1Grade: '', child2Name: '', child2Grade: '' }
  ] });
  const masters = bootstrap(h).masters;
  assert.equal(h.sheets.get('m_members').rows[0].at(-1), '学年');
  assert.equal(masters.members.find(row => row['子どもID'] === 'M001')['学年'], '3年');
  assert.equal(masters.members.find(row => row['子どもID'] === 'M011')['学年'], '1年');
  assert.equal(masters.guardians.find(row => row['表示名'] === '保護者01補助')['家庭ID'], 'H001');
});

test('学年列の移行は既存の子ども名簿行を消さず、再実行しても列を増やさない', () => {
  const h = fresh(); const sheet = h.sheets.get('m_members');
  sheet.rows = [['子どもID', '家庭ID', '氏名', '基本担当楽器', '在籍'], ['M001', 'H001', 'メンバー01', '', true]];
  assert.equal(h.context.migrateMembersSchema().columnsAdded, 1);
  assert.deepEqual(sheet.rows[0], ['子どもID', '家庭ID', '氏名', '基本担当楽器', '在籍', '学年']);
  assert.equal(h.context.migrateMembersSchema().columnsAdded, 0);
  assert.equal(bootstrap(h).masters.members[0]['氏名'], 'メンバー01');
  assert.equal(bootstrap(h).masters.members[0]['学年'], '');
});

test('本番の進行項目は追記保存し、削除後は最新の無効行だけを採用する', () => {
  const h = fresh(); const session = bootstrap(h).sessions[0];
  h.admin('admin_save_sessions', { records: [{ ...session, '種別': '本番' }] });
  const event = bootstrap(h).sessions[0];
  h.admin('admin_save_event', { records: [{ '予定ID': event['予定ID'], '本番名': 'テスト本番', '会場': '平沼小学校', '衣装': 'Tシャツ', '子どもの持ち物': '水筒', '全体連絡': '集合に遅れない' }] });
  const item = { '項目ID': 'TL-001', '予定ID': event['予定ID'], '日区分': '当日', '時刻': '10:00', '並び順': 1, scope: 'ステージ進行', '種別': 'MC', '内容': '開会あいさつ', '場所ID': 'P001', '担当': 'M001', '担当自由入力': '', '持ち物': '', '注意点': '', '有効': true };
  h.admin('admin_save_timeline_items', { records: [item] });
  assert.equal(bootstrap(h).timelineItems.length, 1);
  h.admin('admin_save_timeline_items', { records: [{ ...item, '有効': false }] });
  assert.equal(bootstrap(h).timelineItems.length, 0);
  const rows = h.sheets.get('timeline_items').rows;
  assert.deepEqual(rows[0].slice(-2), ['有効', 'stageJSON']);
  assert.deepEqual(rows.slice(1).map(row => row[rows[0].indexOf('有効')]), [true, false]);
});

test('進行項目の有効列は既存の行を残して移行する', () => {
  const h = fresh(); const sheet = h.sheets.get('timeline_items');
  sheet.rows = [['項目ID', '予定ID', '日区分', '時刻', '並び順', 'scope', '種別', '内容', '場所ID', '担当', '担当自由入力', '持ち物', '注意点'], ['TL-OLD', 'S20260905', '当日', '10:00', 1, '当日進行', '予定', '集合', 'P001', '', '', '', '']];
  const result = h.context.migrateTimelineSchema();
  assert.equal(result.columnsAdded, 1); assert.equal(result.itemsMigrated, 1);
  assert.equal(bootstrap(h).timelineItems[0]['内容'], '集合'); assert.equal(bootstrap(h).timelineItems[0]['有効'], true);
});

test('当番ガイド・年間本番一覧を初回だけ外部シートからアプリDBへ取り込み、保護者へ連絡先を返さない', () => {
  const h = fresh();
  h.properties.set('DUTY_GUIDE_SOURCE_SPREADSHEET_ID', 'DUTY_SOURCE'); h.properties.set('ANNUAL_EVENTS_SOURCE_SPREADSHEET_ID', 'EVENT_SOURCE');
  h.addExternalSpreadsheet('DUTY_SOURCE', { 'シート1': [
    ['平沼マーチングバンド 当番について'], [], ['責任者が練習に立ち会います。'], [], ['練習時間'], ['土曜日', '午前', '10:00〜12:00', '9:45集合'], ['※集合場所は川側の門'], [], ['【練習前】'], ['□門の鍵を開ける'], ['□出席予定を確認'], ['【練習後】'], ['□鍵を返却する']
  ] });
  h.addExternalSpreadsheet('EVENT_SOURCE', { 'シート2': [
    ['年間本番スケジュール'], ['', '本番', '日程', '場所', '演奏時間', '楽器運び', '演奏できる楽器', '連絡先', '事前打ち合わせ', 'その他'], ['7月', '納涼祭', '中旬土曜', '西公会堂', '20分', 'トラック有', '何でも', '運営連絡先', '有', '雨天中止']
  ] });
  assert.equal(parent(h).data.references.status, 'not_imported');
  const imported = h.admin('admin_import_references'); assert.equal(imported.guideItems, 10); assert.equal(imported.annualEvents, 1);
  const parentReferences = parent(h).data.references; const adminReferences = bootstrap(h).references;
  assert.equal(parentReferences.status, 'ready'); assert(parentReferences.guide.items.some(item => item.content === '門の鍵を開ける')); assert.equal(parentReferences.annualEvents[0].name, '納涼祭'); assert(!('contact' in parentReferences.annualEvents[0])); assert.equal(adminReferences.annualEvents[0].contact, '運営連絡先');
  assert.throws(() => h.admin('admin_import_references'), /すでに取り込み済み/);
  h.admin('admin_save_guide_items', { records: [{ '項目ID': 'GI-SOURCE-010', '種別': '手順', '区分': '練習後', '並び順': 10, '内容': '鍵を返却する（更新）', '有効': true }] });
  h.admin('admin_save_annual_event_candidates', { records: [{ '候補ID': 'AEC-SOURCE-001', '並び順': 1, '月': '7月', '本番名': '納涼祭', '日程': '中旬土曜', '場所': '西公会堂', '演奏時間': '20分', '楽器運び': 'トラック有', '演奏できる楽器': '何でも', '連絡先': '更新した連絡先', '事前打ち合わせ': '有', 'その他': '雨天中止', '有効': true }] });
  assert(parent(h).data.references.guide.items.some(item => item.content === '鍵を返却する（更新）')); assert(!JSON.stringify(parent(h).data.references).includes('更新した連絡先'));
  h.admin('admin_save_guide_items', { records: [{ '項目ID': 'GI-SOURCE-010', '種別': '手順', '区分': '練習後', '並び順': 10, '内容': '', '有効': true }] });
  assert(!parent(h).data.references.guide.items.some(item => item.id === 'GI-SOURCE-010'));
  assert(h.admin('admin_backup_references').backedUp); assert.equal(h.sheets.get('reference_backups').getLastRow(), 2);
});

test('旧スキーマ移行は既存列/行を保存・両枠コピー・本番PM空・再実行可能', () => {
  const h = fresh(); const sheet = h.sheets.get('sessions');
  sheet.rows = [['予定ID','月ID','日付','種別','staffing','担当先生ID','集合','開始','終了','解散','場所ID','確定状態','備考'], ['OLD','2026-09','2026-09-05','通常練習','先生あり','T001','09:30','10:00','15:00','15:30','P001','公開',''], ['EVENT','2026-09','2026-09-06','本番','自主練','','09:30','10:00','15:00','15:30','P001','公開','']];
  const old = structuredClone(sheet.rows);
  assert.throws(() => h.admin('admin_create_month', { monthId: '2026-10' }), /migrateSessionsSchema/);
  const result = h.context.migrateSessionsSchema(); assert.equal(result.columnsAdded, 7); assert.equal(result.sessionsMigrated, 2);
  assert.deepEqual(sheet.rows[0].slice(old[0].length), [
    '実施有無_am', 'staffing_am', '担当先生ID_am', '実施有無_pm', 'staffing_pm', '担当先生ID_pm', '集合場所ID'
  ]);
  assert.deepEqual(sheet.rows[0].slice(0, 13), old[0]); assert.deepEqual(sheet.rows[1], old[1]); assert.deepEqual(sheet.rows[2], old[2]);
  const rows = bootstrap(h).sessions; assert.equal(rows[0].staffing_pm, '先生あり'); assert.equal(rows[0]['担当先生ID_pm'], 'T001'); assert.equal(rows[1].staffing_pm, '');
  assert(!('staffing' in rows[0])); const again = h.context.migrateSessionsSchema();
  assert.equal(again.sessionsMigrated, 0); assert.equal(again.columnsAdded, 0);
});

test('月作成:土曜自動生成・前月時刻引継ぎ・重複禁止・締切更新追記', () => {
  const h = fresh(); const s = bootstrap(h).sessions[0]; s['集合'] = '08:00'; s['解散'] = '16:00'; h.admin('admin_save_sessions', { records: [s] });
  const r = h.admin('admin_create_month', { monthId: '2026-10', copyFromMonthId: '2026-09' }); assert.equal(r.sessionsCreated, 5);
  const dates = bootstrap(h).sessions.filter(s => s['月ID'] === '2026-10'); assert.deepEqual(dates.map(s => s['日付']), ['2026-10-03','2026-10-10','2026-10-17','2026-10-24','2026-10-31']);
  assert(dates.every(s => s['集合'] === '08:00' && s['解散'] === '16:00' && s.staffing_am === '未定' && s.staffing_pm === '未定'));
  assert.throws(() => h.admin('admin_create_month', { monthId: '2026-10' }), /既に存在/);
  h.admin('admin_save_month', { monthId: '2026-10', teacherDeadline: '2026-09-20', parentDeadline: '2026-09-25' }); assert.equal(bootstrap(h).months.find(m => m['月ID'] === '2026-10')['先生入力締切'], '2026-09-20');
});

test('前月を引き継がない月作成は1日練習の標準時刻を使う', () => {
  const h = fresh(); h.admin('admin_create_month', { monthId: '2026-10' });
  const first = bootstrap(h).sessions.find(s => s['月ID'] === '2026-10');
  assert.deepEqual([first['集合'], first['開始'], first['終了'], first['解散']], ['09:45', '10:00', '15:00', '15:15']);
});

test('午前午後の先生指定は独立・各枠1〜2名・本番終日・不正な担当と日付を拒否', () => {
  const h = fresh(); const s = bootstrap(h).sessions[0]; Object.assign(s, { staffing_am: '先生あり', '担当先生ID_am': 'T001,T002', staffing_pm: '先生あり', '担当先生ID_pm': 'T002' });
  h.admin('admin_save_sessions', { records: [s] }); assert.equal(bootstrap(h).sessions[0]['担当先生ID_am'], 'T001,T002');
  h.admin('admin_save_sessions', { records: [s] }); assert.equal(bootstrap(h).sessions[0]['担当先生ID_pm'], 'T002');
  assert.throws(() => h.admin('admin_save_sessions', { records: [{ ...s, '担当先生ID_pm': '' }] }), /担当先生/);
  assert.throws(() => h.admin('admin_save_sessions', { records: [{ ...s, '担当先生ID_am': 'T001,T001' }] }), /担当先生/);
  assert.throws(() => h.admin('admin_save_sessions', { records: [{ ...s, '担当先生ID_am': 'T001,T002,T003' }] }), /担当先生/);
  assert.throws(() => h.admin('admin_save_sessions', { records: [{ ...s, '日付': '2026-09-31' }] }), /日付/);
  h.admin('admin_save_sessions', { records: [{ ...s, '予定ID': 'NEW_EVENT', '日付': '2026-09-06', '種別': '本番' }] }); const event = bootstrap(h).sessions.find(s => s['予定ID'] === 'NEW_EVENT'); assert.equal(event.staffing_pm, ''); assert.equal(event['担当先生ID_pm'], '');
});

test('保護者入力は下書き予定を読めるが、実施しない枠への出席は送信できない', () => {
  const h = fresh(); const household = h.context.readTable_('m_households').find(r => r['家庭ID'] === 'H001');
  const bootstrapData = parent(h).data;
  assert.equal(bootstrapData.sessions.length, 0); assert(bootstrapData.inputSessions.some(s => s['予定ID'] === 'S20260905'));
  const session = bootstrap(h).sessions[0]; h.admin('admin_save_sessions', { records: [{ ...session, '実施有無_pm': 'なし' }] });
  const response = h.post({ action: 'save_parent_month', k: household['招待トークン'], attendance: [{ memberId: 'M001', sessionId: session['予定ID'], morning: false, afternoon: true }] });
  assert.equal(response.ok, false); assert.match(response.message, /実施しない枠/);
  assert(h.post({ action: 'save_parent_month', k: household['招待トークン'], attendance: [{ memberId: 'M001', sessionId: session['予定ID'], morning: true, afternoon: false }] }).ok);
  const guardians = h.context.readTable_('m_guardians').filter(row => row['家庭ID'] === 'H001');
  const otherGuardian = h.post({ action: 'save_parent_month', k: household['招待トークン'], dutyOffers: [{ guardianId: guardians[1]['保護者ID'], sessionId: session['予定ID'], available: true }] });
  assert.equal(otherGuardian.ok, false);
});

test('同じ役割に当番を複数追加でき、公開データに時間帯を含める', () => {
  const h = fresh(); const session = bootstrap(h).sessions[0];
  h.admin('admin_save_duty_assignments', { records: [
    { '予定ID': session['予定ID'], '役割': '見守り', '区分': 'A-1', '保護者ID': 'G001' },
    { '予定ID': session['予定ID'], '役割': '見守り', '区分': 'A-2', '保護者ID': 'G002' }
  ] });
  assert.equal(bootstrap(h).dutyAssignments.filter(row => row['予定ID'] === session['予定ID'] && row['役割'] === '見守り').length, 2);
  h.admin('admin_publish_month', { monthId: '2026-09' });
  assert.equal(parent(h).data.dutyAssignments.filter(row => row['予定ID'] === session['予定ID']).length, 2);
  assert(parent(h).data.dutyAssignments.every(row => '区分' in row));
});

for (const afternoon of [true, false]) test(`${afternoon ? '午後' : '午前'}だけ自主練でも緊急連絡先と異なる当番2名が必要・施設申請は任意`, () => {
  const h = fresh(); const s = selfPractice(h, afternoon);
  assert.throws(() => h.admin('admin_publish_month', { monthId: '2026-09' }), error => {
    assert.match(error.message, /緊急連絡先/);
    assert.match(error.message, /当番2名/);
    return true;
  });
  checklist(h, s['予定ID']); assignment(h, s['予定ID'], 'G001'); assignment(h, s['予定ID'], 'G001', '副');
  assert.throws(() => h.admin('admin_publish_month', { monthId: '2026-09' }), /当番2名/);
  assignment(h, s['予定ID'], 'G002', '副'); h.admin('admin_publish_month', { monthId: '2026-09' }); assert.equal(parent(h).data.sessions.length, 4);
});

test('当番再割当/解除は追記・編集で下書き化・再公開・旧担当を表示しない', () => {
  const h = fresh(); const s = selfPractice(h); checklist(h,s['予定ID']); assignment(h,s['予定ID'],'G001'); assignment(h,s['予定ID'],'G002','副'); h.admin('admin_publish_month',{monthId:'2026-09'});
  assignment(h,s['予定ID'],'G003'); assert(!parent(h).data.sessions.some(r => r['予定ID'] === s['予定ID']));
  h.admin('admin_publish_month',{monthId:'2026-09'}); const duties = parent(h).data.dutyAssignments; assert.equal(duties.length,2); assert(duties.some(d => d['表示名'] === '保護者03')); assert(!duties.some(d => d['表示名'] === '保護者01'));
  assignment(h,s['予定ID'],'','副'); assert.throws(() => h.admin('admin_publish_month',{monthId:'2026-09'}), /当番2名/);
});

test('保護者の公開当番は表示名付きallowlistのみ・他家庭連絡事項は不送信', () => {
  const h = fresh(); const s = bootstrap(h).sessions[0]; assignment(h,s['予定ID'],'G002');
  h.context.appendObjects_('attendance',[{'予定ID':s['予定ID'],'子どもID':'M001','午前':true,'午後':false,'連絡事項':'自家庭用'},{'予定ID':s['予定ID'],'子どもID':'M002','午前':true,'午後':true,'連絡事項':'他家庭の秘密連絡'}]);
  h.context.appendObjects_('duty_offers',[{'予定ID':s['予定ID'],'保護者ID':'G001','可否':true,'メモ':'自家庭メモ'},{'予定ID':s['予定ID'],'保護者ID':'G002','可否':true,'メモ':'他家庭の秘密メモ'}]);
  h.admin('admin_publish_month',{monthId:'2026-09'}); const r = parent(h).data;
  assert.equal(r.dutyAssignments[0]['表示名'],'保護者02'); assert.deepEqual(Object.keys(r.dutyAssignments[0]).sort(), ['予定ID','役割','区分','表示名'].sort());
  assert.equal(r.attendance[0]['連絡事項'],'自家庭用'); assert.equal(r.dutyOffers[0]['メモ'],'自家庭メモ'); assert(!JSON.stringify(r).includes('他家庭の秘密'));
  assert.equal(r.attendanceCounts[s['予定ID']].morning,2); assert.deepEqual(bootstrap(h).shared.dutyAssignments,r.dutyAssignments);
});

test('公開状態の直接指定を無視・チェックリスト編集でも公開解除', () => {
  const h = fresh(); const s = selfPractice(h); h.admin('admin_save_sessions',{records:[{...s,'確定状態':'公開'}]}); assert.equal(parent(h).data.sessions.length,0);
  checklist(h,s['予定ID']); assignment(h,s['予定ID'],'G001'); assignment(h,s['予定ID'],'G002','副'); h.admin('admin_publish_month',{monthId:'2026-09'});
  h.admin('admin_save_selfpractice',{records:[{'予定ID':s['予定ID'],'緊急連絡先':''}]}); assert(!parent(h).data.sessions.some(r=>r['予定ID']===s['予定ID'])); assert.throws(()=>h.admin('admin_publish_month',{monthId:'2026-09'}),/緊急連絡先/);
});

test('候補削除は追記墓標・先生/保護者/管理者から除外・再公開で復活しない', () => {
  const h = fresh(); h.admin('admin_publish_month',{monthId:'2026-09'}); const before = structuredClone(h.sheets.get('sessions').rows); const id='S20260905';
  h.admin('admin_delete_session',{sessionId:id}); assert.deepEqual(h.sheets.get('sessions').rows.slice(0,before.length),before);
  h.admin('admin_publish_month',{monthId:'2026-09'}); assert.equal(bootstrap(h).sessions.length,3); assert.equal(parent(h).data.sessions.length,3);
  const teacher=h.context.readTable_('m_teachers')[0]; const r=h.post({action:'teacher_bootstrap',t:teacher['招待トークン']}); assert(!r.data.sessions.some(s=>s['予定ID']===id));
  assert.throws(()=>h.admin('admin_save_teacher_availability',{records:[{sessionId:id,teacherId:'T001',slot:'午前',availability:'○'}]}),/予定ID/);
});

test('管理者の先生可否代理入力APIを維持・通常2枠/本番1枠・履歴追記', () => {
  const h=fresh(); const input={sessionId:'S20260905',teacherId:'T001',slot:'午後',availability:'○'};
  h.admin('admin_save_teacher_availability',{records:[input]}); h.admin('admin_save_teacher_availability',{records:[{...input,availability:'×'}]}); h.admin('admin_save_teacher_availability',{records:[{...input,availability:''}]});
  assert.equal(bootstrap(h).teacherAvailability[0]['可否'],''); assert.equal(h.sheets.get('teacher_availability').getLastRow(),4);
  assert.throws(()=>h.admin('admin_save_teacher_availability',{records:[{...input,slot:'終日'}]}),/午前または午後/);
});

test('先生の可否入力は先生締切を設けず追記保存できる', () => {
  const h = fresh(); const teacher = h.context.readTable_('m_teachers')[0];
  h.admin('admin_save_month', { monthId: '2026-09', teacherDeadline: '2000-01-01', parentDeadline: '' });
  const result = h.post({ action: 'save_teacher_availability', t: teacher['招待トークン'], records: [{ sessionId: 'S20260905', slot: '午前', availability: '○' }] });
  assert.equal(result.ok, true); assert.equal(result.data.saved, 1);
  const cleared = h.post({ action: 'save_teacher_availability', t: teacher['招待トークン'], records: [{ sessionId: 'S20260905', slot: '午前', availability: '' }] });
  assert.equal(cleared.ok, true); assert.equal(cleared.data.saved, 1);
  const afterClear = h.post({ action: 'teacher_bootstrap', t: teacher['招待トークン'] });
  assert.equal(afterClear.data.availability[0]['可否'], '');
});

test('無効トークン/越権/他家庭への書込を拒否・例外でもLock解除', () => {
  const h=fresh(); const household=h.context.readTable_('m_households')[0];
  for(const action of ['admin_bootstrap','parent_bootstrap','admin_create_month']) { const r=h.post({action}); assert.equal(r.ok,false); assert.equal(r.data,undefined); }
  const denied=h.post({action:'admin_publish_month',k:household['招待トークン'],monthId:'2026-09'}); assert.equal(denied.error,'forbidden');
  const r=h.post({action:'save_parent_month',k:household['招待トークン'],attendance:[{memberId:'M002',sessionId:'S20260905',morning:true}]}); assert.equal(r.error,'forbidden'); assert.equal(h.locked,false);
});

test('日付/時刻セルを画面用形式に変換・数式入力を文字列として保存', () => {
  const h=fresh(); assert.equal(h.context.formatCell_(new Date('2026-09-01T00:00:00+09:00'),'月ID'),'2026-09'); assert.equal(h.context.formatCell_(new Date('2026-09-05T00:00:00+09:00'),'日付'),'2026-09-05'); assert.equal(h.context.formatCell_(new Date('2026-09-05T09:30:00+09:00'),'集合'),'09:30');
  assert.equal(h.context.sheetLiteral_('=IMPORTXML("dummy")'),'\'=IMPORTXML("dummy")');
  const s=bootstrap(h).sessions[0]; s['備考']='=架空テキスト'; h.admin('admin_save_sessions',{records:[s]}); assert.equal(bootstrap(h).sessions[0]['備考'],'=架空テキスト');
});

test('保存後の親兄弟2名の回答集計は最新行を採用', () => {
  const h=fresh(); const household=h.context.readTable_('m_households')[0];
  const base={action:'save_parent_month',k:household['招待トークン']}; const attendance=[{memberId:'M001',sessionId:'S20260905',morning:true,afternoon:true},{memberId:'M011',sessionId:'S20260905',morning:true,afternoon:false}];
  assert(h.post({...base,attendance}).ok); assert(h.post({...base,attendance:[{...attendance[0],morning:false}]}).ok); h.admin('admin_publish_month',{monthId:'2026-09'});
  assert.equal(parent(h).data.attendanceCounts.S20260905.morning,1); assert.equal(h.sheets.get('attendance').getLastRow(),4);
});

test('公開データの読取全体が書込と同じLock内で実行される', () => {
  const h=fresh(); const original=h.context.readTable_; let calls=0;
  h.context.readTable_=function(...args) { assert.equal(h.locked,true,'テーブルの読取にLockが必要'); calls++; return original(...args); };
  bootstrap(h); assert(calls>10); assert.equal(h.locked,false);
});
