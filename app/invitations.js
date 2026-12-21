'use strict';
window.BandInvitations=async function(panel,data){
  const names={a:'管理者',k:'保護者',t:'先生'};
  const el=(tag,text,cls='')=>{const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;};
  const button=(label,fn)=>{
    const b=el('button',label);b.type='button';
    b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){msg.textContent=e.message||'処理できません。';}finally{b.disabled=false;}};
    return b;
  };
  const card=el('section','','card'),msg=el('p','登録状況を確認中…'),out=el('div',''),list=el('section','','card');
  msg.setAttribute('role','status');
  card.append(el('h2','初回登録用の招待'),msg,out);panel.append(card,list);
  const call=(action,args)=>BandAPI.access('access_'+action,args,'a');
  function field(title,url){
    const r=el('div','','slot'),input=el('input','');
    input.readOnly=true;input.value=url;input.setAttribute('aria-label',title);
    r.append(el('strong',title),input,button('コピー',async()=>{
      try{await navigator.clipboard.writeText(url);msg.textContent=title+'をコピーしました。';}
      catch{input.select();msg.textContent='選択したURLをコピーしてください。';}
    }));return r;
  }
  async function refresh(){
    const result=await call('list',{});
    list.replaceChildren(el('h2','登録端末と未使用の招待'),button('更新',async()=>{out.replaceChildren();await refresh();}));
    for(const x of result.entries.sort((a,b)=>b.created-a.created)){
      const row=el('div','','slot'),pending=x.state==='invite';
      row.append(el('strong',names[x.role]+' ／ '+x.label),el('p',(pending?'未使用・期限 ':'登録済み ')+new Date(pending?x.expires:x.created).toLocaleString('ja-JP')+' ／ '+x.id.slice(-6)));
      if(x.removable)row.append(button(pending?'招待を取り消す':'端末を解除',async()=>{
        if(!confirm(x.label+' ／ '+x.id.slice(-6)+(pending?' の招待を無効にしますか？':' の端末を解除しますか？再登録には新しい招待が必要です。')))return;
        await call('revoke',{id:x.id,state:x.state});out.replaceChildren();await refresh();msg.textContent='解除しました。';
      }));
      list.append(row);
    }
    return result.owner;
  }
  try{
    const owner=await refresh();
    const common=new URL('./',location.href);
    card.prepend(field('グループ案内用の共通URL',common.href));
    msg.textContent='招待は1端末につき1回、24時間有効です。宛先を確認し、個別に送ってください。';
    const select=el('select',''),label=el('input','');
    select.setAttribute('aria-label','招待する相手');label.placeholder='管理者の名前';label.maxLength=60;label.hidden=true;
    const rows=[];
    select.add(new Option('宛先を選択',''));
    function add(role,id,name){
      rows.push({role,subject:id,label:name});select.add(new Option(names[role]+' ／ '+name,String(rows.length-1)));
    }
    for(const h of data.invites.households)add('k',h.id,h.name);
    for(const t of data.invites.teachers)add('t',t.id,t.name);
    if(owner)add('a','','管理者を追加');
    select.onchange=()=>{label.hidden=rows[select.value]?.role!=='a';out.replaceChildren();};
    const issue=button('1回限りの招待URLを発行',async()=>{
      const row=rows[select.value];if(!row)return;
      const recipient=row.role==='a'?label.value.trim():row.label;
      if(!recipient)throw Error('管理者名を入力してください。');
      if(row.role==='a'&&!confirm(recipient+'さんに名簿の管理・公開・招待発行を含む管理者権限を付与する招待を作りますか？'))return;
      select.disabled=label.disabled=true;
      try{
        out.replaceChildren();
        const r=await call('issue',{...row,label:recipient});
        const link=new URL(common);link.hash='join='+r.code;
        out.append(field(names[row.role]+' ／ '+recipient+' 専用',link.href),
          el('p','有効期限 '+new Date(r.expires).toLocaleString('ja-JP')+' ／ '+r.code.split('.')[0].slice(-6)));
        msg.textContent='個別送信用です。画面を離れると再表示できません。';
        await refresh();
      }finally{select.disabled=label.disabled=false;}
    });
    card.insertBefore(select,out);card.insertBefore(label,out);card.insertBefore(issue,out);
  }catch(e){msg.textContent=e.message;}
};
