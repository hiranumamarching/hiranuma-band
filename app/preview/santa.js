'use strict';
// A private link supplies two display labels. Keep roster, saved scripts and
// backup exports in the original demo vocabulary, including after an edit.
window.SantaLines=(()=>{
  const key='winter.dialogue.labels.v1', show='WINTER-ENCORE';
  const demo=['こより','ふうか'], fallback=['話者A','話者B'];
  let labels=demo, intro='';
  const valid=a=>Array.isArray(a)&&a.length===2&&a[0]!==a[1]&&a.every(s=>typeof s==='string' && /^[\p{L}ー]{1,16}$/u.test(s));
  function start(first,names){
    intro=first||'';
    try{
      if(!intro)sessionStorage.removeItem(key);
      else if(valid(names))sessionStorage.setItem(key,JSON.stringify(names));
      else names=JSON.parse(sessionStorage.getItem(key)||'null');
    }catch{ /* A storage-restricted browser can still show this page. */ }
    labels=valid(names)?names:demo;
  }
  function active(item){
    const id=item?.id||item?.['項目ID'];
    return Boolean(intro && (item?.sessionId||item?.['予定ID'])===show &&
      (item.kind||item['種別'])==='MC' && (id===intro||id===show+'-DIALOGUE'));
  }
  function name(item,s){
    const i=demo.indexOf(s);
    return i<0||!active(item)?s:labels[i];
  }
  function mapText(item,text,reverse=false){
    if(!active(item)||labels===demo||!text)return text;
    return text.split('\n').map(line=>{
      const sep=line.indexOf('　');
      if(sep<1)return line;
      const who=line.slice(0,sep);
      const idx=reverse?labels.indexOf(who):Math.max(demo.indexOf(who),fallback.indexOf(who));
      if(idx<0)return line;
      return (reverse?demo:labels)[idx]+line.slice(sep);
    }).join('\n');
  }
  function project(data){
    const items=data?.performances?.stageItems || data?.stageItems || [];
    for(const item of items)if(active(item)){
      item.title=mapText(item,item.title);
      item.stage.speakerNames=item.stage.speakerNames.map(n=>name(item,n));
    }
  }
  function span(cls,text){
    const n=document.createElement('span');n.className=cls;n.textContent=text;return n;
  }
  function render(box,text){
    box.replaceChildren();
    box.classList.add('voice-lines');
    text.split('\n').forEach((line,i)=>{
      if(i)box.append('\n');
      const sep=line.indexOf('　');
      const who=sep>0?line.slice(0,sep):'';
      let code=labels.indexOf(who);
      if(code<0)code=fallback.indexOf(who);
      if(who==='2人')code=2;
      if(code<0){
        box.append(span(line.startsWith('【')?'voice-cue':'voice-free',line));
        return;
      }
      const row=span('voice-turn voice-'+code,'');
      row.append(span('voice-who',who),span('voice-sep','　'),span('voice-words',line.slice(sep+1)));
      box.append(row);
    });
  }
  function editor(line,grow,input,heading){
    const panel=span('voice-panel',''),toggle=document.createElement('button');
    toggle.type='button';toggle.className='voice-edit';
    function change(edit){
      grow.hidden=!edit;panel.hidden=edit;
      toggle.textContent=edit?'色分け表示':'台本を編集';
      toggle.setAttribute('aria-label',heading+'の'+toggle.textContent);
      if(edit)input.focus();
      else render(panel,input.value);
    }
    toggle.onclick=()=>change(grow.hidden);
    change(false);
    const group=document.createElement('div');group.className='voice-group';
    group.append(panel,grow,toggle);line.append(group);
  }
  return {start,active,name,mapText,project,render,editor};
})();
