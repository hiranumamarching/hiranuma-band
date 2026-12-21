'use strict';
// Read-only winter layouts. The admin editor and print sheets keep their existing renderer.
window.MapView=(()=>{
  const family=location.pathname.endsWith('/parent.html');
  const sampleNote='仮配置です。下が客席。楽器の番号と立ち位置は確認用です。';
  function node(tag,cls,text) {
    const n=document.createElement(tag);
    n.className=cls;
    if(text!==undefined)n.textContent=text;
    if(tag==='button')n.type='button';
    return n;
  }
  function mine(id,selected) {
    // Only the family's own players carry IDs in the preview response.
    return !selected || selected===id || window.WinterSample.isGuardian?.(selected);
  }
  function enlarge(trigger,board,title) {
    const dialog=node('dialog','map-zoom');
    dialog.setAttribute('aria-label',title+'の拡大配置図');
    const top=node('div','map-bar');
    const close=node('button','map-close','閉じる');
    const toggle=node('button','map-fit','全体表示');
    const pane=node('div','map-pane'), copy=board.cloneNode(true);
    copy.classList.add('map-copy');
    pane.tabIndex=0;
    pane.setAttribute('aria-label','配置図。スクロールで移動できます');
    pane.append(copy);
    top.append(toggle,close);
    dialog.append(top,node('h2','',title),pane);
    const note=node('p','map-help','拡大中 · スクロールで移動');
    dialog.append(note);
    const focusPlayer=()=>{
      const player=copy.querySelector('.is-mine')||copy;
      const a=player.getBoundingClientRect(),b=pane.getBoundingClientRect();
      pane.scrollLeft+=(a.left+a.right-b.left-b.right)/2;
      pane.scrollTop+=(a.top+a.bottom-b.top-b.bottom)/2;
    };
    toggle.onclick=()=>{
      const fit=dialog.classList.toggle('is-fit');
      toggle.textContent=fit?'拡大する':'全体表示';
      note.hidden=fit;
      if(!fit)focusPlayer();
    };
    close.onclick=()=>dialog.close();
    dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
    dialog.onclose=()=>{
      dialog.remove();
      if(trigger.isConnected)trigger.focus({preventScroll:true});
    };
    document.body.append(dialog);
    dialog.showModal();
    close.focus({preventScroll:true});
    focusPlayer();
  }
  function mount(container,section,layout,board,legend) {
    section.classList.add('map-read');
    const tools=node('div','map-tools');
    const controls=section.querySelector('.layout-controls');
    if(controls) {
      const opts=node('details','map-options');
      opts.append(node('summary','','表示設定'),controls);
      tools.append(opts);
    }
    const sample=layout.notes===sampleNote;
    if ((container.id==='personal-layout' || container.tagName==='ARTICLE' || !family && container.tagName==='DETAILS') &&
        !container.querySelector(':scope > .map-notice')) {
      container.append(node('p','map-notice',sample?'仮配置です。楽器番号と立ち位置は当日ご確認ください。':'実際の間隔は会場でご確認ください。'));
    }
    const title=layout.name||'配置図';
    // Long custom labels must not run into neighbouring players.
    board.querySelectorAll('g text').forEach(line=>{
      const width=line.parentNode.querySelector('rect').width.baseVal.value-10;
      const glyphs=[...line.textContent].reduce((n,c)=>n+(c.charCodeAt(0)<128 ? .65 : 1),0);
      if (glyphs*(line.classList.contains('layout-instrument-line')?14:17)>width) {
        line.setAttribute('textLength',width);
        line.setAttribute('lengthAdjust','spacingAndGlyphs');
      }
    });
    const selected=[...board.querySelectorAll('.is-mine title')].map(t=>t.textContent);
    if(family)tools.append(node('span',selected.length?'map-mine':'map-other',
      selected.length?selected.join('、'):'この図にお子さんの配置はありません'));
    const trigger=node('button','map-open','拡大');
    trigger.setAttribute('aria-label',title+'の配置図を拡大');
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.onclick=()=>enlarge(trigger,board,title);
    board.onclick=()=>trigger.click();
    tools.append(trigger);
    const names=node('details','map-names');
    names.append(node('summary','','名前・楽器の一覧'),legend);
    section.append(tools,board,names);
    if(layout.notes&&!sample)section.append(node('p','note',layout.notes));
  }
  function fixed(group,grid,title) {
    const trigger=node('button','map-open fixed-open','拡大');
    trigger.setAttribute('aria-label',title+'の配置図を拡大');
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.onclick=()=>enlarge(trigger,grid,title);
    grid.onclick=()=>{if(grid.closest('#workspace'))trigger.click();};
    group.prepend(trigger);
  }
  return {family,mine,mount,fixed};
})();
