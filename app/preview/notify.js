'use strict';
// Local what-if model only. No scheduler, delivery client or recipient identifiers.
window.LinePreview=(()=>{
  const standard='まだ入力がお済みでない方は、出欠・当番可否のご回答をお願いします。\nご回答済みの方はありがとうございます。';
  const defaults={enabled:true,only:true,three:true,one:true,publish:false,after:true,time:'19:00',body:standard};
  const shift=(iso,days)=>new Date(Date.parse(iso+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
  function el(tag,text,cls) {
    const n=document.createElement(tag);
    if (text) n.textContent=text;
    if (cls) n.className=cls;
    return n;
  }
  function button(label,fn,cls) {
    const b=el('button',label,cls); b.type='button'; b.onclick=fn; return b;
  }
  function scenarios(opts,deadline,mode,pending,monthId) {
    const rows=[];
    const month=Number(monthId.slice(5))+'月';
    const date=deadline?MonthView.date(deadline).label:'';
    const link='https://hiranumamarching.github.io/hiranuma-band/app/preview/parent.html?view=answer&month='+monthId+'&v=site1'+(window.WinterSample?.trial?'&trial=start':'');
    const add=(name,when,on,reason,text,admin=false)=>{
      const skip=!opts.enabled?'自動通知オフ':!on?'設定オフ':reason;
      rows.push({name,when,admin,skip,text:skip?'':text});
    };
    if(opts.publish) add('日程公開時','公開したとき',true,'',month+'の予定を公開しました。\n'+link);
    for(const [key,label,offset] of [['three','3日前',-3],['one','前日',-1],['after','締切後',1]]) {
      const count=mode==='done'||(mode==='later'&&offset>-3)?0:mode==='one'?1:mode==='later'?Math.max(pending,1):pending;
      const admin=key==='after';
      const iso=deadline?shift(deadline,offset):'';
      const when=iso?(iso.slice(0,4)!==deadline.slice(0,4)?iso.slice(0,4)+'年':'')+MonthView.date(iso).label+' '+opts.time:'日時未定';
      const reason=!deadline?'締切未設定':!count&&(admin||opts.only)?'未回答なし':'';
      const body=admin?month+'分の回答締切を過ぎました。未回答の'+count+'家庭を管理画面で確認してください。':
        '🎺 平沼マーチング【自動配信】\n'+month+'分の回答締切は'+date+'です。\n\n'+(opts.body.trim()||standard)+'\n\n▼ 出欠・当番の回答（見本）\n'+link;
      add(label,when,opts[key],reason,body,admin);
    }
    return rows;
  }
  function render(panel,{monthId,deadline,pending,unsaved,openDeadline,openGroups}) {
    const root=el('section',null,'ln-demo');
    panel.append(root);
    const store=edit=>WinterSample.notificationDemo(monthId,edit);
    let state;
    try { state=store(); } catch {root.append(el('p','端末の設定を読み込めません。保存設定を確認してください。'));return;}
    const options={...defaults,...state.options};
    const destination=LineGroups.target();
    const sameYear=destination.year===LineGroups.fiscal(monthId);
    function routedRows(){
      const rows=scenarios(options,date.value,mode.value,pending,monthId);
      return rows.map(r=>r.admin||r.skip||sameYear?r:{...r,skip:'対象年度が違います',text:''});
    }
    const title=el('h2','LINE自動通知');
    root.append(title,el('p','シミュレーション専用　LINEには送信されません','ln-notice'));
    const info=el('div',null,'ln-card');
    info.append(el('strong',monthId.replace('-','年')+'月　未回答 '+pending+'家庭'),
      el('p','保存済みの回答締切　'+(deadline?MonthView.date(deadline).label:'未設定')));
    if(unsaved) info.append(el('p','ほかの画面の未保存の変更は反映されません。'));
    info.append(el('p','使用中　'+LineGroups.label(destination)));
    if (!sameYear) info.append(el('p','予定は'+LineGroups.fiscal(monthId)+'年度のためグループ通知を停止します。','ln-notice'));
    info.append(button('通知先を変更',openGroups,'ln-link'));
    info.append(button('締切設定を開く',openDeadline,'ln-link'));
    const settings=el('div',null,'ln-card');
    const sim=el('div',null,'ln-card'), history=el('details',null,'ln-card');
    const saved=el('p','','ln-help');saved.setAttribute('role','status');
    root.append(info,settings,sim,history);
    function persist() {
      try {state=store(v=>{v.options=options;});saved.textContent='設定をこのブラウザに保存しました。';}
      catch {saved.textContent='設定を保存できませんでした。端末の空き容量をご確認ください。';}
    }
    function field(parent,label,control) {
      const row=el('label',null,'ln-field');row.append(el('span',label),control);parent.append(row);
    }
    function toggle(parent,key,label) {
      const input=el('input');input.type='checkbox';input.checked=options[key];input.id='ln-'+key;
      input.onchange=()=>{options[key]=input.checked;persist();draw();};
      field(parent,label,input);
    }
    toggle(settings,'enabled','自動通知を有効にする');
    toggle(settings,'only','未回答があるときだけ催促');
    settings.append(el('p','グループ全員に届く想定です。家庭名と未回答数は文面に入れません。','ln-help'));
    const times=el('div',null,'ln-times');
    toggle(times,'three','締切の3日前');
    toggle(times,'one','締切の前日');
    settings.append(times);
    const clock=el('input');clock.type='time';clock.value=options.time;
    clock.onchange=()=>{options.time=clock.value||options.time;clock.value=options.time;persist();draw();};
    field(settings,'通知時刻（日本時間）',clock);
    const extra=el('details');
    extra.append(el('summary','公開時・締切後の通知'));
    toggle(extra,'publish','公開時に全員へ日程を案内');
    toggle(extra,'after','締切翌日、未回答があれば管理者へ');
    extra.append(el('p','公開時の案内は回答状況に関係なく表示します。','ln-help'));
    const edit=el('details'), body=el('textarea');
    body.maxLength=320;body.rows=5;body.value=options.body;body.setAttribute('aria-label','催促文の本文');
    body.oninput=()=>{options.body=body.value;draw();saved.textContent='本文の編集後に自動保存します。';};
    body.onchange=()=>{options.body=body.value=body.value.trim()||standard;persist();draw();};
    edit.append(el('summary','催促文を編集'),el('p','締切と回答リンクは自動挿入します。個人名は入力しないでください。','ln-help'),body,
      button('標準の文面に戻す',()=>{body.value=standard;body.onchange();},'ln-link'));
    saved.textContent='この月の設定はブラウザ内に自動保存されます。';
    const jump=button('通知予定を試す ↓',()=>sim.scrollIntoView({block:'start'}),'ln-main');
    settings.append(extra,edit,saved,jump);
    sim.append(el('h3','通知シミュレーション'));
    const mode=el('select');
    for (const [id,label] of [['now','現在の回答状況'],['one','未回答が1家庭'],['done','全家庭が回答済み'],['later','前日までに全員回答']]) mode.add(new Option(label,id));
    mode.setAttribute('aria-label','回答状況の想定');mode.onchange=draw;
    const date=el('input');date.type='date';
    date.value=deadline||monthId+'-23';date.onchange=draw;
    const explanation=el('p','','ln-help');
    sim.append(mode,explanation);
    field(sim,'仮の締切',date);
    sim.append(el('p','実際の締切・回答は変わりません。過去の日付も試せます。','ln-help'));
    const list=el('div',null,'ln-list'), receipt=el('p','','ln-help');
    receipt.setAttribute('role','status');
    const run=button('この条件で模擬実行',()=>{
      const rows=routedRows();
      try {
        if (LineGroups.label(LineGroups.target())!==LineGroups.label(destination)) {receipt.textContent='通知先が変わりました。画面を開き直してください。';return;}
      } catch {receipt.textContent='通知先を確認できません。';return;}
      const item={at:Date.now(),destination:sameYear?LineGroups.label(destination):'対象年度の通知先なし',due:date.value,condition:mode.selectedOptions[0].text,rows};
      try {
        state=store(v=>{v.history=[item,...(v.history||[])].slice(0,10);});
        receipt.textContent='模擬履歴に記録しました。実際の送信はありません。';
        drawLog();history.open=true;receipt.scrollIntoView({block:'center'});
      } catch {receipt.textContent='模擬履歴を保存できませんでした。';}
    },'ln-main');
    sim.append(list,run,receipt);
    function rowView(r) {
      const row=el(r.skip?'div':'details',null,'ln-result'+(r.skip?' ln-skip':''));
      const head=el(r.skip?'div':'summary');
      head.append(el('strong',r.name+'　'+r.when),el('span',r.skip?'見送り · '+r.skip:(r.admin?'管理者のみ':'グループ全員')+' · 文面を見る'));
      row.append(head);
      if (!r.skip) row.append(el('p',r.text,'ln-bubble'));
      return row;
    }
    function draw() {
      receipt.textContent='';
      explanation.textContent=mode.value==='later'?'3日前には未回答があり、前日には全員回答済みの想定です。':mode.value==='now'?'現在の未回答数を各通知日に当てはめます。':'';
      const rows=routedRows();
      const active=rows.filter(r=>!r.skip);
      list.replaceChildren(el('strong','グループ '+active.filter(r=>!r.admin).length+'件　管理者のみ '+active.filter(r=>r.admin).length+'件'));
      list.append(el('p',sameYear?'通知先　'+destination.name:'年度が異なるためグループ通知は停止中','ln-help'));
      if (sameYear&&!options.only&&options.enabled) list.append(el('p','全員が回答済みでも催促する設定です。','ln-notice'));
      rows.forEach(r=>list.append(rowView(r)));
    }
    function drawLog() {
      const items=state.history||[];
      history.replaceChildren(el('summary','模擬送信履歴（'+items.length+'件）'),el('p','直近10回の試行を表示します。','ln-help'));
      for (const entry of items) {
        const group=el('details');
        group.append(el('summary',new Date(entry.at).toLocaleString('ja-JP')+'　'+entry.condition),el('p','仮の締切　'+(entry.due||'未設定')));
        if (entry.destination) group.append(el('p','グループ設定　'+entry.destination));
        entry.rows.forEach(r=>group.append(rowView(r)));history.append(group);
      }
    }
    draw();drawLog();
  }
  return {render};
})();
