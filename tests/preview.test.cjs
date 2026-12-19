const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

// 端末内の保存領域だけを共有し、画面ごとにプレビューのコードを読み直す。
function preview() {
  const storage = new Map();
  function open(role) {
    const context = vm.createContext({
      window: {}, crypto: webcrypto, structuredClone,
      document: { addEventListener() {} },
      localStorage: {
        getItem: key => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, value)
      }
    });
    for (const file of ['preview-api.js', 'participation.js']) {
      vm.runInContext(readFileSync(join(__dirname, '../app/preview', file), 'utf8'), context, { filename: file });
    }
    return { api: context.window.BandAPI.create(role), summary: context.participationSummary };
  }
  return open;
}

test('プレビュー：下書きは回答対象に残り、再公開で日程に戻り、削除後は復活しない', async () => {
  const open = preview();
  const admin = open('a').api;
  const parent = () => open('k').api.request('parent_bootstrap');
  const event = (await parent()).sessions.find(s => s['種別'] === '本番');
  const matches = s => s['予定ID'] === event['予定ID'];
  const month = { monthId: event['月ID'] };
  await admin.request('admin_save_sessions', { records: [{ ...event, '備考': '更新テスト' }] });
  const draft = await parent();
  assert(!draft.sessions.some(matches));
  assert(draft.inputSessions.some(matches));
  await admin.request('admin_publish_month', month);
  assert.equal((await parent()).sessions.find(matches)['備考'], '更新テスト');
  await admin.request('admin_delete_session', { sessionId: event['予定ID'] });
  const deleted = await parent();
  assert(!deleted.sessions.some(matches));
  assert(!deleted.inputSessions.some(matches));
  await admin.request('admin_publish_month', month);
  assert(!(await parent()).sessions.some(matches));
});

test('プレビュー：兄弟の出欠・家庭の当番可否・先生の可否を保存し、管理者画面の集計と照合', async () => {
  const open = preview();
  const parent = open('k').api;
  const data = await parent.request('parent_bootstrap');
  const day = data.inputSessions.find(s => s['種別'] === '通常練習');
  const sessionId = day['予定ID'];
  const guardianId = data.guardians[0]['保護者ID'];
  assert.equal(data.members.length, 2);
  const admin = open('a');
  const before = admin.summary(day, await admin.api.request('admin_bootstrap'));
  await parent.request('save_parent_month', {
    attendance: data.members.map((m, i) => ({ sessionId, guardianId, memberId: m['子どもID'], morning: i === 0, afternoon: null })),
    dutyOffers: [{ sessionId, guardianId, morning: true, afternoon: false, available: true }]
  });
  await open('t').api.request('save_teacher_availability', { records: [{ sessionId, slot: '午前', availability: '○' }] });
  const saved = await admin.api.request('admin_bootstrap');
  const after = admin.summary(day, saved);
  assert.equal(after.periods[0].present.length, 1);
  assert.equal(after.periods[0].absent.length, 1);
  assert.equal(after.periods[0].pending.length, before.periods[0].pending.length - 2);
  assert.equal(after.periods[1].pending.length, before.periods[1].pending.length);
  for (const [i, shift] of after.shifts.entries()) {
    assert.equal(shift.pending.length, before.shifts[i].pending.length - 1);
    assert.equal(shift.candidates.length, i === 0 ? 1 : 0);
    assert.equal(after.periods[i].assigned.length, 0);
  }
  assert(saved.teacherAvailability.some(a => a['予定ID'] === sessionId && a['枠'] === '午前' && a['可否'] === '○'));
});
