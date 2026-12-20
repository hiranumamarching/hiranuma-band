'use strict';
window.calendarEditor = (card,all,events,previous,trial) => {
  const label=trial?'公式サイトの掲載見本（端末内のみ）':'公式サイトに一般公開する内容';
  const add=(parent,tag,text='')=>{
    const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;
  };
  const input=(parent,text,type,value)=>{
    const wrap=add(parent,'label');
    const field=add(wrap,'input'); field.type=type;
    if(type==='checkbox'){field.checked=!!value;wrap.append(' '+text);}
    else {wrap.prepend(text);field.value=value||'';field.maxLength=80;}
    return field;
  };
  const box=add(card,'section');box.className='site-options';
  add(box,'h3',label);
  add(box,'p','この月の掲載内容を下の一覧で差し替えます。初回は通常練習を選択済みです。追加日と本番は選んでください。チェックを外すと公式サイトから消えます。個人名や集合場所などの内部情報は入力しないでください。');
  const today=new Date(Date.now()+32400000).toISOString().slice(0,10);
  const readers=[];
  for(const s of all){
    const event=s['種別']==='本番',id=s['予定ID'],date=s['日付'];
    if(date<today||(!event&&s['種別']!=='通常練習')||(s['実施有無_am']==='なし'&&(event||s['実施有無_pm']==='なし')))continue;
    const old=previous?.find(r=>r.id===id&&r.type===(event?'event':'practice'));
    const group=add(box,'fieldset');
    const check=input(group,date+'（'+'日月火水木金土'[new Date(date+'T00:00:00').getDay()]+'） '+s['種別'],'checkbox',old||(!event&&!previous));
    const fields=add(group,'div');
    let read;
    if(event){
      const info=events.find(e=>e['予定ID']===id)||{};
      const title=input(fields,'公開する本番名','text',old?.title??info['本番名']);
      const venue=input(fields,'公開会場','text',old?.venue??info['会場']);
      const start=input(fields,'出演開始','time',old?.start??s['開始']);
      const end=input(fields,'出演終了','time',old?.end??s['終了']);
      read=()=>({id,title:title.value.trim(),venue:venue.value.trim(),start:start.value,end:end.value});
    }else{
      const tags=['金管','ドラム','鍵盤','合奏','基礎練習'].map(t=>[t,input(fields,t,'checkbox',old?.parts?.includes(t))]);
      read=()=>({id,parts:tags.filter(([,f])=>f.checked).map(([t])=>t)});
    }
    readers.push(()=>{
      fields.hidden=!check.checked;
      if(!check.checked)return null;
      const choice=read(),time=[event?choice.start:s['開始'],event?choice.end:s['終了']].join('〜');
      return {choice,line:[date,time==='〜'?'時間未定':time,event?choice.title||'本番名を入力してください':'練習',event?choice.venue:choice.parts.join('・')].filter(Boolean).join('　')};
    });
  }
  add(box,'h4',trial?'掲載イメージ':'一般公開の最終確認');
  const list=add(box,'ul');
  const refresh=()=>{
    const rows=readers.map(read=>read()).filter(Boolean);
    const lines=rows.length?rows.map(r=>r.line):['この月は掲載なし（掲載中の日程も取り下げます）'];
    list.replaceChildren();lines.forEach(line=>add(list,'li',line));
    return {website:rows.map(r=>r.choice),lines:[label,...lines]};
  };
  box.addEventListener('input',refresh);refresh();return refresh;
};
