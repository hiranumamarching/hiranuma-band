'use strict';
window.MonthView=(()=>{
  const today=()=>new Date(Date.now()+32400000).toISOString().slice(0,10);
  // 内閣府 国民の祝日・休日 https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html
  const holidays={
    2026:'0101 0112 0211 0223 0320 0429 0503 0504 0505 0506 0720 0811 0921 0922 0923 1012 1103 1123',
    2027:'0101 0111 0211 0223 0321 0322 0429 0503 0504 0505 0719 0811 0920 0923 1011 1103 1123'
  };
  function date(iso) {
    const [y,m,d]=iso.split('-'), day=new Date(iso+'T12:00:00Z').getUTCDay();
    const holiday=holidays[y]?.split(' ').includes(m+d);
    return {label:Number(m)+'/'+Number(d)+'（'+'日月火水木金土'[day]+(holiday?'・祝':'')+'）',
      tone:holiday||day===0?'holiday':day===6?'saturday':''};
  }
  function el(tag,cls,text) {
    const n=document.createElement(tag); n.className=cls;
    if(text) n.textContent=text;
    return n;
  }
  function fold(s,content,status,warning=false,hint='') {
    const wrap=el('details','month-row'), top=el('summary','month-head');
    const day=date(s['日付']), time=el('time',day.tone,day.label);
    time.dateTime=s['日付'];
    const name=el('span','month-kind',s['種別']);
    if(hint) name.append(el('small','',hint));
    top.append(time,name,el('span','month-result'+(warning?' needs':'')+(status==='回答済'?' done':''),status));
    wrap.append(top,content);
    PracticeMusic.dayLink(wrap,s);
    return wrap;
  }
  function reminder(families,month,deadline) {
    const wrap=el('details','reminder');
    wrap.id='reminder';
    const count=families.size;
    wrap.append(el('summary','',count?'未回答 '+count+'家庭　一覧・LINE文面':'未回答 0家庭'));
    wrap.append(el('p','','表示月のうち、今日以降の出欠・当番可否を集計しています。'));
    if(!count) return wrap;
    const compose=el('button','remind-create','LINEの催促文を作成');
    compose.type='button';
    const box=el('div','remind-box');
    compose.onclick=()=>{
      const text=el('textarea','');
      text.setAttribute('aria-label','LINE用の文面');
      text.readOnly=true;
      const link=new URL('https://hiranumamarching.github.io/hiranuma-band/app/preview/parent.html');
      link.search=new URLSearchParams({view:'answer',month,v:'month1'});
      const dates=[...new Set([...families.values()].flatMap(f=>[...f.days.keys()]))].sort();
      const due=deadline?(deadline<today()?'回答締切の'+date(deadline).label+'を過ぎています。変更が必要な場合は管理者にご連絡ください。':'回答締切は'+date(deadline).label+'です。'):'';
      text.value=['【テスト版】平沼マーチング',Number(month.slice(5))+'月の出欠・当番可否のご確認をお願いします。','対象日　'+dates.map(d=>date(d).label).join('、'),
        '現在、未回答の項目があるご家庭は'+count+'家庭です。',due,
        deadline&&deadline<today()?'':'未回答の項目がある方は、入力して「回答を保存」を押してください。','ご回答済みの方はありがとうございます。','▼ 出欠回答（架空データの見本）',link.href].filter(Boolean).join('\n');
      const copy=el('button','remind-copy','文面をコピー'), result=el('p','');
      copy.type='button'; result.setAttribute('role','status');
      copy.onclick=async()=>{
        try { await navigator.clipboard.writeText(text.value); result.textContent='コピーしました。LINEに貼り付けてください。'; }
        catch {text.focus();text.select();result.textContent='文面を長押ししてコピーしてください。';}
      };
      box.replaceChildren(el('p','','家庭名は含みません。自動送信はされません。'),text,copy,result);
      if(navigator.share) {
        const share=el('button','remind-share','共有先を選ぶ');
        share.type='button';
        share.onclick=async()=>{try{await navigator.share({text:text.value});}catch(e){if(e.name!=='AbortError')result.textContent='コピーして共有してください。';}};
        box.insertBefore(share,result);
      }
      compose.hidden=true;
    };
    wrap.append(compose,box,el('h3','','未回答の家庭（管理者用）'));
    for(const family of families.values()) {
      const entry=el('div','remind-entry');
      entry.append(el('strong','',family.name));
      for(const [iso,parts] of [...family.days].sort(([a],[b])=>a.localeCompare(b)))
        entry.append(el('span','',date(iso).label+'　'+[...parts].join('・')));
      wrap.append(entry);
    }
    return wrap;
  }
  return {date,today,fold,reminder};
})();
