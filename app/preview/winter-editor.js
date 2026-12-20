'use strict';
// Work on a copy until the user applies the stage to the winter show.
window.editWinterStage = function({stations,layouts,apply,width=4}) {
  const make=(tag,text,cls)=>{
    const n=document.createElement(tag);
    if (text!=null) n.textContent=text;
    if (cls) n.className=cls;
    return n;
  };
  const button=(text,action,cls)=>{
    const b=make('button',text,cls);
    b.type='button';b.onclick=action;
    return b;
  };
  const dialog=make('dialog',null,'base-dialog');
  dialog.setAttribute('aria-label','全曲共通の基本配置');
  const original=stations.map(([name,x,y])=>({name,x,y,original:name}));
  let draft=structuredClone(original),selected=0;
  const history=[];
  const grid=make('div',null,'winter-grid base-grid');
  const initialWidth=width;
  const view=window.WinterSample.stageView(grid);
  const size=make('select',null,'base-width');
  size.setAttribute('aria-label','ステージの横幅');
  for (let n=4;n<=12;n++) size.add(new Option('横 '+n+'台',n));
  size.onchange=()=>{
    const value=Number(size.value);
    if (draft.some(s=>s.x>=2*value)) {
      size.value=String(width);message.textContent='右端の楽器を左に移動してから幅を縮めてください。';return;
    }
    remember();width=value;draw();
  };
  const message=make('p','','base-notice');
  message.setAttribute('role','status');
  const tools=make('div',null,'base-tools');
  const name=make('input');
  name.type='text';name.maxLength=40;name.setAttribute('aria-label','楽器名');
  const arrows=make('div',null,'base-arrows');
  const title=make('h2','基本配置を編集');
  const undo=button('元に戻す',()=>{
    if (!history.length) return;
    ({draft,selected,width}=history.pop());
    draw('直前の変更を戻しました。');
  });
  const remember=()=>history.push({draft:structuredClone(draft),selected,width});
  const count=s=>s.original?layouts.filter(l=>l.items.some(i=>i.kind==='instrument' && i.label===s.original)).length:0;
  const occupied=(x,y,skip)=>draft.findIndex((s,i)=>i!==skip && s.y===y && Math.abs(s.x-x)<2);
  function move(x,y) {
    const s=draft[selected];
    if (x<1||x>=2*width||y<1||y>6) {draw('ステージ内に移動してください。');return;}
    if (x===s.x && y===s.y) {draw();return;}
    const target=occupied(x,y,selected);
    if (target>=0 && draft[target].x!==x) {draw('位置が重なります。空いている場所か、別の楽器の中央に移動してください。');return;}
    remember();
    if (target>=0) Object.assign(draft[target],{x:s.x,y:s.y});
    Object.assign(s,{x,y});
    draw(target>=0?'2つの楽器の位置を入れ替えました。':'位置を変更しました。');
  }
  for (const [symbol,title,dx,dy] of [['←','左',-1,0],['↑','奥',0,-1],['↓','手前',0,1],['→','右',1,0]]) {
    const b=button(symbol,()=>{
      const {x,y}=draft[selected];
      const target=occupied(x+dx,y+dy,selected);
      move(dx && target>=0 ? draft[target].x : x+dx,y+dy);
    });
    b.setAttribute('aria-label',title+'に移動');
    arrows.append(b);
  }
  function add() {
    for (let y=1;y<=6;y++) for (const start of [1,2]) for (let x=start;x<width*2;x+=2) {
      if (occupied(x,y,-1)!==-1) continue;
      remember();
      let n=1;
      while (draft.some(s=>s.name==='楽器'+n)) n++;
      draft.push({name:'楽器'+n,x,y,original:null});
      selected=draft.length-1;
      draw('楽器名を入力してください。');
      name.focus(); name.select(); return;
    }
    message.textContent='空きがありません。並びを調整してください。';
  }
  const remove=button('削除',()=>{
    const s=draft[selected],n=count(s);
    if (!confirm('「'+s.name+'」を全曲の配置から外しますか？'+(n?' '+n+'件の配置図から担当も外れます。':''))) return;
    remember();draft.splice(selected,1);selected=Math.min(selected,draft.length-1);
    draw('削除しました。全曲に適用する前なら元に戻せます。');
  },'danger');
  function cancel() {
    if ((width===initialWidth && JSON.stringify(draft)===JSON.stringify(original))||confirm('基本配置の変更を破棄しますか？')) dialog.close();
  }
  const done=button('全曲に適用',()=>{
    if (!validate()) return;
    const changed=apply(draft,width);
    if (changed===false) {message.textContent='保存中です。少し待ってからお試しください。';return;}
    dialog.close();
  },'primary');
  const extraNames=new Set(layouts.flatMap(l=>l.items.filter(i=>i.kind==='instrument' && !original.some(s=>s.name===i.label)).map(i=>i.label)));
  function validate() {
    const labels=draft.map(s=>s.name.trim());
    const error=labels.includes('')?'楽器名を入力してください。':
      new Set(labels).size!==labels.length||labels.some(label=>extraNames.has(label))?'同じ楽器名があります。番号などで区別してください。':'';
    name.setAttribute('aria-invalid',String(!!error));
    done.disabled=!!error || (width===initialWidth && JSON.stringify(original)===JSON.stringify(draft));
    undo.disabled=!history.length;
    if (error) message.textContent=error;
    return !error;
  }
  let editing=false;
  let rowCount=4;
  name.oninput=()=>{
    if (!editing) {remember();editing=true;}
    draft[selected].name=name.value.trim();
    grid.children[selected].textContent=name.value||'名称未入力';
    message.textContent='';validate();
  };
  name.onblur=()=>{editing=false;};
  function attachDrag(tile,i) {
    tile.onclick=()=>{if(selected!==i){selected=i;draw();grid.children[i].focus({preventScroll:true});}};
    tile.onpointerdown=e=>{
      if (!e.isPrimary || e.button!==0) return;
      const x=e.clientX,y=e.clientY;
      const rect=grid.getBoundingClientRect();
      const stepX=(rect.width+3)/(width*2),stepY=(rect.height+5)/rowCount;
      if (tile.setPointerCapture) tile.setPointerCapture(e.pointerId);
      let dx=0,dy=0;
      tile.classList.add('moving');
      tile.onpointermove=ev=>{
        if (ev.pointerId!==e.pointerId) return;
        dx=ev.clientX-x;dy=ev.clientY-y;
        tile.style.transform='translate('+dx+'px,'+dy+'px)';
      };
      function finish(ev) {
        if (ev.pointerId!==e.pointerId) return;
        tile.onpointermove=tile.onpointerup=tile.onpointercancel=tile.onlostpointercapture=null;
        tile.classList.remove('moving');tile.style.transform='';
        if (ev.type!=='pointerup') return;
        selected=i;
        move(draft[i].x+Math.round((ev.clientX-x)/stepX),draft[i].y+Math.round((ev.clientY-y)/stepY));
      }
      tile.onpointerup=tile.onpointercancel=tile.onlostpointercapture=finish;
    };
  }
  function draw(text='') {
    grid.replaceChildren();message.textContent=text;
    rowCount=Math.min(6,1+Math.max(3,...draft.map(s=>s.y)));
    grid.style.setProperty('--base-rows',String(rowCount));
    draft.forEach((s,i)=>{
      const b=make('button',s.name||'名称未入力','winter-place');
      b.type='button';b.style.gridColumn=s.x+' / span 2';b.style.gridRow=String(s.y);
      b.setAttribute('aria-pressed',String(selected===i));
      attachDrag(b,i);grid.append(b);
    });
    size.value=String(width);
    view.refresh(width,rowCount);
    const {x,y}=draft[selected];
    [x===1,y===1,y===6,x===width*2-1].forEach((disabled,i)=>arrows.children[i].disabled=disabled);
    name.value=draft[selected].name;
    remove.disabled=draft.length===1;validate();
  }
  const header=make('div',null,'base-row');
  header.append(title,undo);
  const bar=make('div',null,'base-row base-actions');
  bar.append(button('キャンセル',cancel),done);
  const label=make('label','楽器名');
  label.append(name);
  tools.append(label,remove);
  const controls=make('div',null,'base-controls');
  controls.append(tools,arrows);
  const top=make('div',null,'base-row');
  top.append(size,make('strong','ステージ奥'),button('＋ 楽器を追加',add));
  dialog.append(header,make('p','ドラッグか矢印で移動。別の楽器に重ねると位置を交換します。'),top,view.root,
    make('div','客席側','winter-front'),controls,message,bar);
  dialog.oncancel=e=>{e.preventDefault();cancel();};
  // Mobile keyboards can shrink only the visual viewport.
  const viewport=window.visualViewport;
  function keepNameVisible() {
    if (document.activeElement!==name) return;
    window.requestAnimationFrame?.(()=>{
      if (!dialog.open || document.activeElement!==name) return;
      const box=dialog.getBoundingClientRect(), field=name.getBoundingClientRect();
      const top=Math.max(box.top,viewport?.offsetTop||0)+8;
      const bottom=Math.min(box.bottom,viewport?viewport.offsetTop+viewport.height:innerHeight)-8;
      if (field.bottom>bottom) dialog.scrollTop+=field.bottom-bottom;
      else if (field.top<top) dialog.scrollTop+=field.top-top;
    });
  }
  name.addEventListener('focus',keepNameVisible);
  window.addEventListener('resize',keepNameVisible);
  viewport?.addEventListener('resize',keepNameVisible);
  dialog.onclose=()=>{
    window.removeEventListener('resize',keepNameVisible);
    viewport?.removeEventListener('resize',keepNameVisible);
    dialog.remove();
  };
  document.body.append(dialog);draw();dialog.showModal();
};
