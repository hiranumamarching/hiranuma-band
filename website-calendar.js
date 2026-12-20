'use strict';
(()=>{
  const endpoint='https://script.google.com/macros/s/AKfycbyHCjWCQTb6H61Sz4hAY4Luo83e5i3SR0wkmUPRdtI-3P2o-VzdBmovHv48pK-kZUVMYg/exec?action=website_calendar';
  const practice=document.getElementById('practice-calendar');
  const events=document.getElementById('event-calendar');
  const today=new Date(Date.now()+32400000).toISOString().slice(0,10);
  const add=(parent,tag,text,cls='')=>{
    const item=document.createElement(tag);
    item.className=cls;item.textContent=text;parent.append(item);return item;
  };
  function display(months){
    const rows=Object.values(months).flat();
    if(!Object.hasOwn(months,'2027-01')){
      for(const date of ['2027-01-09','2027-01-16'])rows.push({type:'practice',date});
    }
    const rehearsals=document.createDocumentFragment(),shows=document.createDocumentFragment();
    rows.filter(r=>r.date>=today).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start)).forEach(r=>{
      const [year,m,d]=r.date.split('-').map(Number);
      const date=m+'月'+d+'日（'+'日月火水木金土'[new Date(year,m-1,d).getDay()]+'）';
      const time=r.start||r.end?(r.start||'未定')+'〜'+(r.end||'未定'):'時間は決まりしだいお知らせします';
      if(r.type==='practice'){
        const li=add(rehearsals,'li','');
        add(li,'span',date,'date');
        add(li,'span',[time,r.parts?.join('・')].filter(Boolean).join('　'),'time');
      }else if(r.type==='event'){
        const p=add(shows,'p','');
        add(p,'strong',year+'年'+date+' '+r.title);
        add(p,'br','');add(p,'span',time);
        if(r.venue){add(p,'br','');add(p,'span','会場　'+r.venue);}
      }
    });
    if(!rehearsals.childNodes.length)add(rehearsals,'li','次回の練習日は決まりしだいお知らせします。');
    practice.replaceChildren(rehearsals);
    if(shows.childNodes.length)events.replaceChildren(shows);
  }
  display({});
  fetch(endpoint,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'})
    .then(response=>response.json()).then(data=>{
      if(!data.ok||!data.months)throw Error();
      display(data.months);
    }).catch(()=>{practice.textContent='日程を取得できませんでした。時間をおいて再度ご確認ください。';});
})();
