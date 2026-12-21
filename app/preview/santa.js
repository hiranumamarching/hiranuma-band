'use strict';
// Private links supply the two narrators or the performance cast. Keep roster, saved scripts and
// backup exports in the original demo vocabulary, including after an edit.
window.SantaLines=(()=>{
  const key='winter.dialogue.labels.v1', show='WINTER-ENCORE';
  const demo=['こより','ふうか'], fallback=['話者A','話者B'];
  let labels=demo, intro='', cast=[], aliases=[];
  const valid=a=>Array.isArray(a)&&[2,10].includes(a.length)&&new Set(a).size===a.length&&a.every(s=>typeof s==='string' && /^[\p{L}ー]{1,16}$/u.test(s));
  function start(first,names,originals){
    intro=first||'';
    try{
      if(!intro)sessionStorage.removeItem(key);
      else if(valid(names))sessionStorage.setItem(key,JSON.stringify(names));
      else names=JSON.parse(sessionStorage.getItem(key)||'null');
    }catch{ /* A storage-restricted browser can still show this page. */ }
    cast=intro && valid(names) && names.length===10 ? names.slice(0,9):[];
    labels=cast.length?[names[4],names[9]]:intro&&valid(names)?names:demo;
    aliases=originals||[];
  }
  function active(item){
    const id=item?.id||item?.['項目ID'];
    return Boolean(intro && (item?.sessionId||item?.['予定ID'])===show &&
      (item.kind||item['種別'])==='MC' && (id===intro||id===show+'-DIALOGUE'));
  }
  function memberName(sessionId,s,id){
    if(sessionId!==show || !cast.length)return s;
    const i=aliases.indexOf(s);
    if(i<0 || i>=cast.length || id && id!=='M'+String(i+1).padStart(3,'0'))return s;
    return cast[i];
  }
  function layoutLabel(layout,item){
    return item.kind==='person'?memberName(layout.sessionId,item.label,item.memberId):item.label;
  }
  function cardMembers(sessionId,members){
    if(sessionId!==show || !cast.length)return members;
    return members.filter(m=>{
      const i=aliases.indexOf(m['氏名']);
      return i<cast.length || m['子どもID']!=='M'+String(i+1).padStart(3,'0');
    });
  }
  function notice(sessionId,value){
    if(sessionId===show && cast.length && value==='楽器を音楽室へ戻し次第、解散。担当は架空名、立ち位置は仮です。')
      return '楽器を音楽室へ戻し次第、解散。立ち位置は仮です。';
    return value;
  }
  function name(item,s,id){
    const i=demo.indexOf(s);
    if(i>=0 && active(item) && (!id || id===['M005','M010'][i]))return labels[i];
    return memberName(item?.sessionId||item?.['予定ID'],s,id);
  }
  function roster(sessionId){
    const result=document.createDocumentFragment();
    if(sessionId!==show || !cast.length)return result;
    const section=document.createElement('section');
    section.className='show-cast';
    section.setAttribute('aria-label','出演メンバー');
    const heading=document.createElement('h3');
    heading.textContent='出演メンバー';
    heading.append(span('show-count',cast.length+'名'));
    const list=document.createElement('ul');
    for(const n of cast){
      const li=document.createElement('li');
      li.textContent=n;
      list.append(li);
    }
    const narration=document.createElement('p');
    narration.append(span('','サンタの掛け合い'),span('',labels.join('・')));
    section.append(heading,list,narration);
    result.append(section);
    return result;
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
    for(const item of items)if(item.sessionId===show){
      item.title=mapText(item,item.title);
      item.stage.speakerNames=item.stage.speakerNames.map(n=>name(item,n));
      item.stage.prepareNames=item.stage.prepareNames.map(n=>name(item,n));
      for(const mic of item.stage.microphones){
        mic.fromName=name(item,mic.fromName);
        mic.toName=name(item,mic.toName);
      }
      for(const handoffs of Object.values(item.handoffs||{}))for(const h of handoffs)h.other=name(item,h.other);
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
  return {start,active,name,memberName,layoutLabel,cardMembers,notice,roster,mapText,project,render,editor};
})();
