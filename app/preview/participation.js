'use strict';
// 「母」「父」など、別の家庭と混同しやすい表示名には家庭名を添える。
function dutyGuardianName(g, masters) {
  if (!g) return '退籍保護者';
  const name = g['表示名'] || '保護者';
  const same = masters.guardians.filter(other => other['表示名'] === g['表示名']);
  if (same.length < 2 && !/^(父|母|パパ|ママ|保護者|お父さん|お母さん)$/.test(name)) return name;
  const family = masters.households.find(h => h['家庭ID'] === g['家庭ID']);
  const group = same.filter(other => other['家庭ID'] === g['家庭ID']);
  const suffix = group.length > 1 ? '（' + (group.indexOf(g)+1) + '）' : '';
  return (family?.['家庭名'] ? family['家庭名']+'・' : '') + name + suffix;
}
// 候補は本番のみ保護者別。割当は保護者別。時間帯ごとに家庭内で1人でも可否を入力すれば回答済み。

function participationSummary(session, data, onMissing) {
  const yes = v => [true, 'true', 1, '1', '○'].includes(v);
  const no = v => [false, 'false', 0, '0', '×'].includes(v);
  const active = key => data.masters[key].filter(x => yes(x['在籍']));
  const rows = key => data[key].filter(x => x['予定ID'] === session['予定ID']);
  const event = session['種別'] === '本番';
  const slots = (event ? [['am','終日']] : [['am','午前'],['pm','午後']])
    .filter(([key]) => session['実施有無_' + key] !== 'なし');
  const children = active('members');
  const attendance = new Map(rows('attendance').map(a => [a['子どもID'], a]));
  const guardians = new Map(active('guardians').map(g => [g['保護者ID'], g]));
  const families = new Map(active('households').map(h => [h['家庭ID'], h['家庭名']]));
  const respondents = new Set([...guardians.values()].map(g => g['家庭ID']).filter(id => families.has(id)));
  const offers = rows('dutyOffers').filter(o => respondents.has(guardians.get(o['保護者ID'])?.['家庭ID']));
  const assignments = rows('dutyAssignments').filter(d => guardians.has(d['保護者ID']));
  const dayCount = new Set(assignments.map(d => d['保護者ID'])).size;
  const self = !event && slots.some(([key]) => session['staffing_' + key] === '自主練');
  const shortage = self ? Math.max(0, 2 - dayCount) : 0;
  const periods = slots.map(([key,label]) => {
    const field = key === 'am' ? '午前' : '午後';
    const present = [], absent = [], pending = [];
    for (const child of children) {
      const value = attendance.get(child['子どもID'])?.[field];
      if (onMissing && !yes(value) && !no(value) && families.has(child['家庭ID']))
        onMissing(child['家庭ID'],families.get(child['家庭ID']),label+'の出欠');
      (yes(value) ? present : no(value) ? absent : pending).push(child['氏名']);
    }
    const assigned = new Set(assignments.filter(d => event || String(d['区分']).startsWith('午後-') === (key === 'pm')).map(d => d['保護者ID']));
    return {label, present, absent, pending, assigned:[...assigned].map(id => dutyGuardianName(guardians.get(id),data.masters))};
  });
  // 本番も保護者画面は午前・午後別の回答。終日可とは推定しない。
  const shifts = (event && slots.length ? ['午前','午後'] : periods.map(p => p.label)).map(label => {
    const pending = new Set(respondents), candidates = new Set();
    for (const answer of offers) {
      const value = answer[label + '可否'], id = answer['保護者ID'];
      if (yes(value) || no(value)) pending.delete(guardians.get(id)['家庭ID']);
      if (yes(value)) candidates.add(event ? id : guardians.get(id)['家庭ID']);
    }
    if (onMissing) for (const id of pending) onMissing(id,families.get(id),label+'の当番');
    return {label, pending:[...pending].map(id => families.get(id) || '家庭名未設定'),
      candidates:[...candidates].map(id => event ? dutyGuardianName(guardians.get(id),data.masters) : families.get(id) || '家庭名未設定')};
  });
  return {periods, shifts, shortage, self, dayCount};
}
