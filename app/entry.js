'use strict';
(async()=>{
  const names={k:'保護者',t:'先生',a:'管理者'}, pages={k:'parent',t:'teacher',a:'admin'};
  const roles=Object.keys(names), $=id=>document.getElementById(id);
  const code=new URLSearchParams(location.hash.slice(1)).get('join');
  const menu=location.search==='?roles';
  if(location.hash || location.search)history.replaceState(null,'',location.pathname);
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  window.addEventListener('hashchange',()=>location.reload());
  const render=(title,status)=>{$('title').textContent=title;$('status').textContent=status;$('actions').replaceChildren();};
  function button(label,fn,css='go'){
    const b=document.createElement('button');b.textContent=label;b.className=css;b.onclick=fn;$('actions').append(b);
  }
  function home(){location.replace('./?roles');}
  function save(role,value) {
    const key='hiranuma.device.'+role;
    localStorage.setItem(key,value);
    if(localStorage.getItem(key)!==value)throw Error('ブラウザの保存設定を確認してください。');
    localStorage.removeItem('hiranuma.app.token.'+role);
  }
  async function verify(role,token){
    const r=await BandAPI.access('access_status',{[role]:token});
    return r.device===token.split('.')[1];
  }
  async function register(role){
    render('登録中です','この画面を閉じずにお待ちください。');
    const key='hiranuma.pending.'+role;
    try{
      const random=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
      const device='D.'+code.split('.')[0]+'.'+random;
      localStorage.setItem(key,device);
      if(localStorage.getItem(key)!==device)throw Error();
      const result=await BandAPI.access('access_claim',{code,device});
      if(result.role!==role)throw Error();
      save(role,device);
      localStorage.removeItem(key);
      render('登録できました',names[role]+'として登録しました。次回からこの共通入口をお使いください。');
      button(names[role]+'の画面へ',()=>location.replace(pages[role]+'.html'));
      button('共通入口を表示',home,'quiet');
    }catch{
      render('登録結果を確認してください','共通入口で登録状態を確認できます。未登録の場合は招待を開き直すか、管理者に再発行を依頼してください。');
      button('共通入口で確認',home);
    }
  }
  try{
    if(code){
      const info=await BandAPI.access('access_inspect',{code});
      if(!roles.includes(info.role))throw Error();
      const old=BandAPI.device(info.role);
      render(names[info.role]+'の初回登録',
        (info.owner?'管理責任者用です。新方式への切り替えで全員の旧URLと旧認証が無効になります。再設定時は前の管理責任者端末が無効になります。\n':'')+
        (old?'このブラウザの同じ役割の登録先が入れ替わります。\n':'')+
        '自分宛ての招待であることを確認してください。共有端末での登録は避けてください。\n有効期限　'+new Date(info.expires).toLocaleString('ja-JP'));
      button(info.owner?'切り替えて管理責任者として登録':'このブラウザで登録',()=>register(info.role));
      button('今は登録しない',home,'quiet');return;
    }
    const valid=[],failed=[];
    for(const role of roles){
      const key='hiranuma.pending.'+role,pending=localStorage.getItem(key);
      if(pending){
        try{if(await verify(role,pending))save(role,pending);localStorage.removeItem(key);}
        catch(e){if(e.code==='unauthorized')localStorage.removeItem(key);else failed.push(role);}
      }
      const token=BandAPI.device(role);
      if(!token)continue;
      try{if(await verify(role,token))valid.push(role);}
      catch(e){if(e.code==='unauthorized')BandAPI.create(role).forget();else failed.push(role);}
    }
    if(!menu&&valid.length===1&&!failed.length){location.replace(pages[valid[0]]+'.html');return;}
    render(valid.length?'役割を選択':'初めての方へ',failed.length?'一部の登録を確認できません。通信環境を確認してください。':
      valid.length?'このブラウザに登録済みの役割で開きます。':'管理者から個別に届いた招待URLをこのブラウザで開き、初回登録してください。');
    for(const role of valid)button(names[role]+'で開く',()=>location.assign(pages[role]+'.html'));
    if(failed.length)button('再確認',home,'quiet');
    for(const role of valid)button(names[role]+'の登録をこのブラウザから外す',()=>{
      if(confirm('再登録には新しい招待が必要です。端末の権限を停止するには管理者に解除をご依頼ください。登録を外しますか？')){
        BandAPI.create(role).forget();home();
      }
    },'quiet');
  }catch(e){
    render('登録を確認できません',e.code==='unauthorized'?'使用済み、期限切れ、または無効な招待です。登録済みなら共通入口から開けます。':'接続とブラウザの保存設定を確認し、再度開いてください。');
    button('共通入口へ',home);
  }
})();
