'use strict';
// Winter rehearsal only. No authentication, messages, or edits to the member directory.
window.WinterAccess=(()=>{
  function el(tag,text,cls){
    const node=document.createElement(tag);
    if(text!==undefined)node.textContent=text;
    if(cls)node.className=cls;
    return node;
  }
  function action(text,run,cls){
    const b=el('button',text,cls);
    b.type='button'; b.onclick=run;
    return b;
  }
  const note=text=>el('p',text,'ac-note');
  function render(panel,active,dirty){
    const root=el('section',undefined,'ac');
    panel.append(root);
    if(dirty){root.append(note('名簿の変更を保存してから、管理者・年度更新を開いてください。'));return;}
    const families=active('households').map(h=>{
      const id=h['家庭ID'];
      const children=active('members').filter(m=>m['家庭ID']===id);
      const people=active('guardians').filter(g=>g['家庭ID']===id).map(g=>({
        id:'g/'+g['保護者ID'],name:g['表示名'],group:'h/'+id,role:'保護者'
      }));
      return {id:'h/'+id,name:h['家庭名'],people,children};
    }).filter(h=>h.people.length);
    const teachers=active('teachers').map(t=>{
      const id='t/'+t['先生ID'],name=t['氏名'];
      return {id,name,people:[{id,name,group:id,role:'先生'}]};
    });
    const groups=[...families,...teachers];
    const people=groups.flatMap(g=>g.people);
    const person=id=>people.find(p=>p.id===id);
    const name=id=>person(id)?.name||'名簿外';
    const first=person('g/G001')||people[0];
    if(!first){root.append(note('名簿に保護者か先生を登録してください。'));return;}
    const groupIds=groups.map(g=>g.id);
    const initial=()=>({year:2026,admins:[first.id],off:[],known:groupIds,log:[]});
    let db,state;
    try{
      db=WinterSample.accessDemo();
      state=db.state||initial();
      // New groups require an explicit start after the first save.
      state.off=groupIds.filter(id=>!state.known.includes(id)||state.off.includes(id));
      state.admins=state.admins.filter(id=>person(id)&&!state.off.includes(person(id).group));
    }catch{root.append(note('権限の見本を読み込めません。端末の保存設定を確認してください。'));return;}
    const available=p=>!state.off.includes(p.group);
    const admin=p=>state.admins.includes(p.id);
    const affiliation=p=>p.role==='先生'?'先生':families.find(h=>h.id===p.group).name;
    const who=p=>p.name+'（'+affiliation(p)+'）';
    const card=title=>{
      const box=el('section',undefined,'ac-box');
      if(title)box.append(el('h3',title));
      root.append(box);return box;
    };
    function page(title){
      const heading=el('h2',title); heading.tabIndex=-1;
      root.replaceChildren(el('div','現在 '+state.year+'年度　／　この端末だけの見本','ac-tag'),heading,
        note('ログインやDriveの共有設定は変わりません。'));
      if(panel.isConnected){heading.focus({preventScroll:true});window.scrollTo(0,0);}
    }
    function commit(next,message,reset=false){
      if(!next.admins.some(id=>person(id)&&!next.off.includes(person(id).group)))return;
      next.known=groupIds;
      if(!reset)next.log=[{year:next.year,message},...state.log].slice(0,20);
      try{db.save(next);}
      catch{
        const error=el('p','保存できませんでした。別の画面での変更や端末の容量を確認し、再読み込みしてください。','ac-error');
        error.setAttribute('role','alert');root.replaceChildren(error);return;
      }
      render(panel,active,false);
      const done=el('div',message,'ac-success');done.setAttribute('role','status');
      panel.lastElementChild.querySelector('h2').after(done);
      root.remove();
    }
    function review(title,lines,apply,back=home){
      page('変更内容の確認');
      const box=card(title);
      lines.forEach(line=>box.append(el('p',line)));
      box.append(action('この端末に反映',apply,'primary'),action('戻る',back));
    }
    function home(){
      page('管理者・年度更新');
      const box=card('現在の管理者　'+state.admins.length+'人');
      for(const id of state.admins){
        const row=el('div',undefined,'ac-row');
        const identity=el('span');
        identity.append(el('strong',name(id)),el('small',affiliation(person(id))));
        row.append(identity,action('交代',()=>choose(id)));
        if(state.admins.length>1)row.append(action('解除',()=>{
          const msg=name(id)+' の管理者権限を解除しました。';
          review('管理者を解除',[who(person(id))+' は'+person(id).role+'として引き続き参加できます。'],
            ()=>commit({...state,admins:state.admins.filter(a=>a!==id)},msg));
        },'danger'));
        box.append(row);
      }
      if(!state.admins.length)box.append(note('名簿の変更で管理者がいなくなりました。先に管理者を追加してください。'));
      box.append(action('＋ 管理者を追加',()=>choose(),'primary'));
      const year=card('年度替わりの確認');
      const counts=items=>items.filter(g=>!state.off.includes(g.id)).length;
      year.append(el('p','利用中　'+counts(families)+'家庭・先生'+counts(teachers)+'人'),
        action((state.year+1)+'年度の権限を準備  ›',()=>annual(true),'ac-next'),
        action('今年度の権限を確認・変更',()=>annual(false)));
      const rights=el('details',undefined,'ac-box');
      rights.append(el('summary','一人ずつ権限を確認'));
      const lookup=el('select'), result=el('p');
      lookup.setAttribute('aria-label','権限を確認する人');
      result.setAttribute('role','status');
      for(const p of people)lookup.append(new Option(who(p),p.id));
      lookup.onchange=()=>{
        const p=person(lookup.value);
        result.textContent=!available(p)?'利用停止中':(admin(p)?'管理者 ＋ ':'')+p.role+'　／　楽譜・音源の閲覧可';
      };
      lookup.onchange();rights.append(lookup,result);
      root.append(rights);
      const log=el('details',undefined,'ac-box');
      log.append(el('summary','変更履歴（'+state.log.length+'件）'));
      for(const entry of state.log)log.append(note(entry.year+'年度　'+entry.message));
      if(!state.log.length)log.append(note('まだ変更はありません。'));
      root.append(log,action('権限の見本を初期状態に戻す',()=>review('見本をリセット',
        ['権限と変更履歴だけを2026年度の初期状態に戻します。名簿や出欠はそのままです。'],
        ()=>commit(initial(),'権限の見本を初期状態に戻しました。',true)),'ac-reset'));
    }
    function choose(old){
      page(old?'管理者の交代':'管理者の追加');
      const box=card(old?'前任　'+name(old):'管理者を増やす');
      const label=el('label',old?'後任を選ぶ':'新しい管理者を選ぶ');
      const select=el('select');
      select.append(new Option('名簿から選択',''));
      for(const p of people.filter(available)){
        if(old?p.id===old:admin(p))continue;
        select.append(new Option(who(p)+(admin(p)?'・管理者':''),p.id));
      }
      label.append(select);box.append(label);
      if(select.length===1)box.append(note('選べる人がいません。名簿と今年度の利用状況を確認してください。'));
      const next=action('内容を確認',()=>{
        const id=select.value,p=person(id);
        if(!p||!available(p)||id===old)return;
        const admins=[...new Set([...state.admins.filter(a=>a!==old),id])];
        const lines=[who(p)+' が名簿や権限を管理できます。'];
        if(old)lines.push(name(old)+' は管理を終了し、'+person(old).role+'として残ります。卒業・退任の場合は年度更新で利用を停止してください。');
        const msg=old?name(old)+' から '+name(id)+' に交代しました。':name(id)+' を管理者に追加しました。';
        review(old?'管理者を交代':'管理者を追加',lines,()=>commit({...state,admins},msg),()=>choose(old));
      },'primary');
      next.disabled=true;select.onchange=()=>{next.disabled=!select.value;};
      box.append(note('保護者・先生としての役割はそのままです。'),next,action('キャンセル',home));
    }
    function annual(advance,choice=new Set(state.off)){
      const year=state.year+Number(advance);
      page(year+'年度の利用設定');
      const summary=card(advance?'卒業・退任する方を確認':'今年度の変更');
      if(groups.some(g=>!state.known.includes(g.id)))summary.append(note('新しく追加した家庭・先生は「開始」を選ぶと利用できます。'));
      summary.append(note('卒業・退任は「停止」にします。兄弟が残る家庭は継続してください。名簿や過去の回答は残ります。'));
      const count=el('strong'),warn=el('p',undefined,'ac-error');
      count.setAttribute('role','status');summary.append(count);
      const changed=()=>groups.filter(g=>choice.has(g.id)!==state.off.includes(g.id));
      const reviewYear=()=>{
        if(next.disabled)return;
        const affected=changed();
        const lines=affected.map(g=>(choice.has(g.id)?'停止　':!state.known.includes(g.id)?'開始　':'再開　')+g.name);
        const message=year+'年度　'+(affected.length?lines.join('、'):'全員の利用設定を継続');
        review(year+'年度に反映', [count.textContent,...lines,'管理者　'+state.admins.map(name).join('、'),
          advance?'反映すると、この見本の年度が切り替わります。予定やLINE通知先は変わりません。':'この見本の利用設定だけを更新します。'],
          ()=>commit({...state,year,off:[...choice]},message),()=>annual(advance,choice));
      };
      const next=action('変更内容を確認',reviewYear,'primary');
      function refresh(){
        const stopped=groups.filter(g=>choice.has(g.id));
        const blocked=stopped.flatMap(g=>g.people.filter(admin));
        count.textContent='利用可 '+(groups.length-stopped.length)+'件　停止 '+stopped.length+'件　変更 '+changed().length+'件';
        warn.textContent=blocked.length?blocked.map(p=>p.name).join('、')+' は管理者です。先に交代または解除してください。':
          !state.admins.length?'管理者を追加してください。':'';
        next.disabled=!!warn.textContent||(!advance&&!changed().length);
      }
      for(const [title,list] of [['家庭',families],['先生',teachers]]){
        const box=card(title+'　'+list.length+(list===teachers?'人':'家庭'));
        for(const g of list){
          const row=el('label',undefined,'ac-row'), info=el('span');
          info.append(el('strong',g.name));
          if(g.people.some(admin))info.append(el('small','管理者あり','ac-badge'));
          if(g.children?.length)info.append(el('small',g.children.map(c=>c['氏名']+(c['学年']?'（'+c['学年']+'）':'')).join('・')));
          const select=el('select');
          select.setAttribute('aria-label',g.name);
          select.append(new Option(!state.known.includes(g.id)?'開始':state.off.includes(g.id)?'再開':'継続','on'),new Option('停止','off'));
          const update=()=>{row.classList.toggle('ac-off',choice.has(g.id));select.value=choice.has(g.id)?'off':'on';};
          select.onchange=()=>{if(select.value==='off')choice.add(g.id);else choice.delete(g.id);update();refresh();};
          update();row.append(info,select);box.append(row);
        }
      }
      const footer=el('div',undefined,'ac-actions');
      footer.append(warn,next,action('戻る',home));root.append(footer);refresh();
    }
    home();
  }
  return {render};
})();
