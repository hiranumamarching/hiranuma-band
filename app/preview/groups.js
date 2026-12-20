'use strict';
// Standalone preview. There are no LINE credentials or network calls.
window.LineGroups=(()=>{
  const fiscal=month=>Number(month.slice(0,4))-(Number(month.slice(5))<4?1:0);
  const demo=year=>({year,name:'平沼マーチング'+year,size:12});
  const label=g=>g.year+'年度　'+g.name+'（'+g.size+'人）';
  const thisMonth=()=>MonthView.today().slice(0,7);
  const store=edit=>WinterSample.notificationDemo('groups',edit);
  function read() {
    const value=store();
    return {active:2026,groups:[demo(2026),demo(2027)],history:[],...value};
  }
  function target() {
    const state=read();
    const group=state.groups.find(g=>g.year===state.active);
    if(!group) throw Error();
    return group;
  }
  function el(tag,text,cls) {
    const n=document.createElement(tag);
    if(text)n.textContent=text;
    if(cls)n.className=cls;
    return n;
  }
  function button(text,action,cls='ln-link'){
    const b=el('button',text,cls);b.type='button';b.onclick=action;return b;
  }
  function render(panel,openNotify) {
    const root=el('section',null,'ln-demo group-demo');
    panel.append(root);
    const status=el('p','','group-status');status.setAttribute('role','status');
    function draw(message='') {
      let state;
      try {state=read();} catch {root.replaceChildren(el('p','通知先を読み込めません。保存設定を確認してください。'));return;}
      const current=state.groups.find(g=>g.year===state.active);
      const used=state.month===thisMonth()?state.used||0:0;
      const left=Math.max(0,200-used);
      const currentCard=el('div',null,'ln-card group-current');
      currentCard.append(el('small','使用中の通知先　｜　'+current.year+'年度'),el('h3',current.name),
        el('p','参加者 '+current.size+'人　・　接続済み（見本）'));
      const edit=el('div',null,'ln-card'), form=el('details'), proof=el('div'), log=el('details',null,'ln-card');
      const confirm=el('div',null,'group-confirm');
      const cancel=()=>{confirm.replaceChildren();confirm.hidden=true;};
      cancel();
      status.textContent=message;
      root.replaceChildren(el('h2','LINE通知先設定'),el('p','架空グループでの操作です。LINEには送信されません。','ln-notice'),
        status,currentCard,confirm,edit,proof,log);
      function apply(next,entry) {
        try {
          const saved=store(v=>{
            if ((v.revision||0)!==(state.revision||0)) throw Error();
            Object.assign(v,state,next,{revision:(state.revision||0)+1,history:[{at:Date.now(),text:entry},...state.history].slice(0,10)});
          });
          draw(saved.history[0].text);
        } catch {draw('保存できませんでした。最新の通知先と端末の保存設定を確認してください。');}
        status.scrollIntoView({block:'center'});
      }
      function prompt(title,description,action,fn) {
        confirm.hidden=false;
        const go=button(action,fn,'ln-main group-accept');
        confirm.replaceChildren(el('strong',title),el('p',description),go,button('キャンセル',cancel));
        confirm.scrollIntoView({block:'center'});
      }
      currentCard.append(button('通知先を変更 ↓',()=>edit.scrollIntoView({block:'start'}),'ln-main'));
      currentCard.append(button('テスト送信を試す',()=>{
        prompt('宛先　'+label(current),'「平沼マーチングの通知テストです。返信は不要です。」', '模擬送信する',()=>{
          apply({month:thisMonth(),used:used+current.size},current.name+'へ模擬送信しました（'+current.size+'通）。');
        });
      },'ln-link group-test'),button('自動通知の設定を見る',openNotify));
      const meter=el('progress');meter.max=200;meter.value=used;meter.setAttribute('aria-label','模擬通数');
      currentCard.append(el('p',thisMonth().replace('-','年')+'月の模擬通数　'+used+' / 200通'),meter,
        el('small','この人数であと'+Math.floor(left/current.size)+'回。年度を切り替えても同じ月の通数は引き継ぎます。','ln-help'));
      if(left<current.size) currentCard.querySelector('.group-test').disabled=true;
      edit.append(el('h3','年度ごとのグループ'));
      function switchTo(group,groups) {
        prompt('通知先を切り替えますか？','停止　'+label(current)+'\n開始　'+label(group)+'\n旧年度の予定は新グループにも送りません。','この通知先に切り替える',()=>{
          apply({active:group.year,groups},group.name+'に切り替えました。'+current.name+'への通知は停止しました。');
        });
      }
      for(const g of [...state.groups].sort((a,b)=>a.year-b.year)) {
        const active=g.year===current.year;
        const row=el('div',null,'group-row');
        row.append(el('strong',g.year+'年度'),el('span',active?'使用中':'停止中',active?'group-on':'group-off'),
          el('small',g.name+'　'+g.size+'人'));
        const actions=el('div',null,'group-actions');
        if (!active) actions.append(button('この年度に変更',()=>switchTo(g,state.groups),'ln-link group-switch'));
        actions.append(button('編集',()=>{
          cancel(); form.open=true; year.value=g.year; year.disabled=true;
          name.value=g.name; size.value=g.size; error.textContent='';
          form.firstChild.textContent=g.year+'年度の通知先を編集';
          submit.textContent='変更を確認';form.scrollIntoView({block:'center'});
        },'ln-link group-edit'));
        row.append(actions);
        edit.append(row);
      }
      const add=form, error=el('p');error.setAttribute('role','alert');
      add.append(el('summary','＋ 新しい年度のグループを追加'));
      function input(title,type,value) {
        const field=el('label',title),n=el('input');
        n.type=type;n.value=value;n.required=true;field.append(n);add.append(field);return n;
      }
      const nextYear=Math.max(...state.groups.map(g=>g.year))+1;
      const year=input('年度（4月始まり）','number',nextYear);
      year.min=2000;year.max=2099;
      const name=input('グループ名（架空の名前）','text',demo(nextYear).name);
      name.maxLength=40;
      const size=input('参加人数','number',12);size.min=1;size.max=999;
      add.oninput=cancel;
      const submit=button('追加して切り替える',()=>{
        if(!year.checkValidity()||!size.checkValidity()||!name.value.trim()) {error.textContent='年度・グループ名・参加人数を確認してください。';return;}
        if(!year.disabled&&state.groups.some(g=>g.year===+year.value)) {error.textContent='登録済みの年度です。上の一覧から選んでください。';return;}
        const g={year:+year.value,name:name.value.trim(),size:+size.value};
        error.textContent='';
        if (!year.disabled) {switchTo(g,[...state.groups,g]);return;}
        const old=state.groups.find(item=>item.year===g.year);
        if (g.name===old.name&&g.size===old.size){error.textContent='変更はありません。';return;}
        prompt('通知先の情報を変更しますか？','変更前　'+label(old)+'\n変更後　'+label(g)+'\n使用中の年度は変わりません。','変更を保存',()=>{
          apply({groups:state.groups.map(item=>item.year===g.year?g:item)},g.year+'年度の通知先を更新しました。');
        });
      });
      add.append(submit,button('編集をやめる',()=>draw()),error);
      edit.append(add);
      proof.append(el('p','4月〜翌年3月を1年度とし、予定と同じ年度の使用中グループだけを通知先にします。通数はこの画面の模擬送信だけを集計します。','ln-help'));
      log.append(el('summary','切り替え・模擬送信履歴（'+state.history.length+'件）'));
      for(const item of state.history) log.append(el('p',new Date(item.at).toLocaleString('ja-JP')+'　'+item.text));
    }
    draw();
  }
  return {render,target,label,fiscal};
})();
