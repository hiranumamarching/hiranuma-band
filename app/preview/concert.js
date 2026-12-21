'use strict';
// Standalone, fictitious rehearsal data. No imports, network, or production identifiers.
(() => {
  const params = new URLSearchParams(location.search);
  const trial=params.get('trial')==='start';
  const teacher=location.pathname.endsWith('teacher.html');
  const adminPage=location.pathname.endsWith('admin.html');
  const parentPage=location.pathname.endsWith('parent.html');
  // This route identifies a fictitious household only. It carries no credentials.
  const ownFamily=parentPage && params.get('family')==='mine';
  const demoMonth=/^20\d{2}-(0[1-9]|1[0-2])$/.test(params.get('month')) ? params.get('month') : '';
  const returnTab=['home','event','plan','more','publish','references','deadline','roster','notify','groups'].includes(params.get('back')) ? params.get('back') : 'home';
  const roles=node('nav','preview-roles');
  roles.setAttribute('aria-label','テスト版の役割切り替え');
  for (const [role,name] of [['admin','管理者'],['parent','保護者'],['teacher','先生']]) {
    const file=role+'.html';
    const active=location.pathname.endsWith('/'+file);
    const item=node(active?'span':'a','',name);
    if (active) {
      item.setAttribute('aria-current','page');
      if (ownFamily) item.textContent='保護者（自分）';
    } else {
      const query=new URLSearchParams({v:'group1',view:'home'});
      if (adminPage && role==='parent') {
        item.id='my-family-link';
        item.append(node('small','','自分の出欠・当番'));
        query.set('family','mine');
      } else if (ownFamily && role==='admin') {
        item.textContent='管理者に戻る';
        if (demoMonth) query.set('month',demoMonth);
        if (returnTab==='home') query.set('view','home');
        else { query.delete('view'); query.set('back',returnTab); }
      } else if (role==='parent') {
        query.set('demo','roles');
        const person=params.get('person');
        if (/^M[0-9]{3}$/.test(person)) query.set('person',person);
      }
      if(trial){query.set('trial','start');query.set('v','site1');}
      query.set('v','kit1');
      item.href=file+'?'+query;
    }
    roles.append(item);
  }
  if (!parentPage || ownFamily || params.get('demo')==='roles') document.body.prepend(roles);
  const month = trial?'2027-01':'2026-12', id = 'WINTER-SHOW';
  const member = n => 'M' + String(n).padStart(3,'0');
  const mcLines = [
    {id:'WIN-T2', person:member(3), label:'ごあいさつ・1曲目の紹介', text:"みなさんこんにちは！平沼マーチングバンドです\n1曲目に演奏したのは【オーシャンゼリゼ】です\n曲の途中に別の曲がかくれていたのですが気づいた人はいますか？？\n実は・・・ダニーボーイという曲がかくれていました。\n楽しんでもらえましたか？"},
    {id:'WIN-T3', person:member(8), label:'ディズニーメドレーの紹介', text:"次はディズニーの色々な曲をメドレーで演奏します。\nアラジンやリトルマーメイド、イッツアスモールワールドなど、ディズニーの世界を\n楽しんでください"},
    {id:'WIN-T6', person:member(11), label:'クリスマスの曲を紹介', text:"今日はクリスマスコンサートなので、クリスマスソングを演奏します。\nきよしこの夜、ジングルベル 続けてお聞きください"},
    {id:'WIN-T9', person:member(6), label:'最後の曲とサンタの紹介', text:"最後の曲はあわてんぼうのサンタクロースです。\n曲名の通り慌てたサンタクロースが登場するかもしれません！注目しながらお聞きください"},
    {id:'WIN-T11', person:member(9), label:'終演のごあいさつ', text:"これで平沼マーチングバンドの演奏を終わります。この後もクリスマスコンサートをお楽しみください！\n最後まで聞いてくれてありがとうございました！"},
    {id:'WIN-T12', person:member(1), label:'アンコールの紹介', text:"アンコールありがとうございます。アンコール曲は横浜市歌です。この曲は私たちの住む横浜にゆかりのある親しまれてる曲です。\nとても親しまれている曲です。歌えるかたはぜひ歌いながらお聞きください"},
  ];
  const person=ownFamily?'M001':params.get('person')||'M001';
  const household = mcLines.some(c=>c.person===person) ? (Number(person.slice(1))-1)%10 : 0;
  // Only expand unchanged captions from the original winter demo. Never replace user edits.
  function expandCaptions(h) {
    if(trial)return;
    const rows=h.sheets.get('timeline_items')?.rows;
    if (!rows?.length) return;
    const [key,session,kind,content]=['項目ID','予定ID','種別','内容'].map(k=>rows[0].indexOf(k));
    for (const row of rows.slice(1)) {
      if (row[session]!==id || row[kind]!=='MC') continue;
      const cue=mcLines.find(c=>c.id===row[key]);
      if (cue && row[content]===cue.label) row[content]=cue.text;
    }
  }
  const songs = [
    ['オー・シャンゼリゼ', [2,1,3], [4,5], [11,6], 7],
    ['メドレー① フレンド・ライク・ミー', [4,5,2], [8,1], [], 7],
    ['メドレー② アンダー・ザ・シー', [5,3,9], [8,4], [], 7],
    ['きよしこの夜', [], [], [], 0],
    ['ジングルベル', [10,11,6], [4,2], [1], 0],
    ['あわてんぼうのサンタクロース', [2,1,8], [5,9], [4], 7, 11],
    ['横浜市歌（アンコール）', [3,1,6], [5,9], [], 7]
  ];
  function makeLayout([name,wood,bells,drums,vibes,triangle],index) {
    const items = [];
    function add(n,label,x,y) {
      if (!n) return;
      const code = 'P'+n;
      items.push({id:code,kind:'person',label:'奏者',memberId:member(n),x,y},
        {id:'PAIR-'+code,kind:'instrument',label,memberId:'',x,y:y+13});
    }
    wood.forEach((n,i)=>add(n,'木琴'+(i+1),[18,50,82][i],69));
    bells.forEach((n,i)=>add(n,'グロッケン'+(i+1),[18,50][i],40));
    drums.forEach((n,i)=>add(n,'ドラム'+(i+1),[18,50][i],11));
    add(vibes,'ビブラフォン',82,40);
    add(triangle,'トライアングル',82,11);
    return {id:'WIN-L'+index,sessionId:id,name,items,active:true,
      notes:'仮配置です。下が客席。楽器の番号と立ち位置は確認用です。'};
  }
  // Seed only missing Saturdays. Never publish an existing draft or recreate a deleted date.
  function addPractices(h) {
    if(trial)return;
    const marker='DEMO_DEC_PRACTICES_V1';
    if (h.properties.has(marker)) return;
    const db=h.context;
    const existing=db.readTable_('sessions');
    const taken=new Set(existing.map(s=>s['日付']));
    const ids=new Set(existing.map(s=>s['予定ID']));
    const published=db.publishedMonths_().some(m=>m['月ID']===month);
    const defaults=db.createSaturdaySessions_(month,'')[0];
    const additions=[];
    // December 19 is reserved for the concert, including when it is rescheduled.
    for (const day of ['05','12','26']) {
      const date=month+'-'+day;
      const key='S'+date.replace(/-/g,'');
      if (taken.has(date) || ids.has(key)) continue;
      additions.push({...defaults,'予定ID':key,'日付':date,'確定状態':published?'公開':'下書き'});
    }
    db.appendObjects_('sessions',additions);
    h.properties.set(marker,'1');
  }
  function seed(h) {
    h.admin('admin_create_month',{monthId:month,generateSaturdays:false});
    const sample=h.admin('admin_bootstrap').sessions[0];
    const event={...sample,'予定ID':id,'月ID':month,'日付':month+'-19','種別':'本番',
      '集合':'09:45','開始':'14:30','終了':'14:50','解散':'15:40',
      '実施有無_am':'実施',staffing_am:'未定','担当先生ID_am':'','実施有無_pm':'なし',staffing_pm:'','担当先生ID_pm':'',
      '備考':'冬のコンサートの操作見本。配置・マイク・引率分担は仮設定です。'};
    h.admin('admin_save_sessions',{records:[event]});
    h.admin('admin_save_event',{records:[{'予定ID':id,'本番名':'クリスマスコンサート（見本）','会場':'イベント広場（架空）',
      '衣装':'緑のパーカー・黒のズボンを着て集合','子どもの持ち物':'お昼ごはん・飲み物',
      '全体連絡':'架空名での操作見本です。立ち位置・楽器番号・保護者の分担・マイクの受け渡しは仮設定です。'}]});
    const layouts=songs.map(makeLayout).filter(l=>l.items.length);
    const instruments=[...new Set(layouts.flatMap(l=>l.items.filter(i=>i.kind==='instrument').map(i=>i.label)))];
    h.admin('admin_save_instruments',{records:instruments.map((label,i)=>({'楽器ID':'WIN-I'+i,'表示名':label,'有効':true}))});
    h.admin('admin_save_layouts',{records:layouts});
    const days=[
      ['09:45','学校集合・衣装と持ち物の確認','G001,G011,M001,M011'],
      ['10:00','レッスン・リハーサル','M001,M011'],
      ['12:00','昼食','M001,M011'],['12:40','最終リハーサル','M001,M011'],
      ['13:00','楽器を1階へ運ぶ','G011'],['13:15','子どもを引率して会場へ移動','G001,M001,M011'],
      ['13:30','楽器の積み込み・会場搬入（2往復）','G011'],['14:00','搬入後の車両移動','G011'],
      ['14:30','演奏開始','M001,M011'],['14:50','終演・楽器の確認','G001,G011'],
      ['15:00','楽器を戻して学校へ移動','G001,G011,M001,M011'],['15:40','解散','G001,G011,M001,M011']
    ];
    const records=days.map(([time,title,assigned],i)=>({'項目ID':'WIN-D'+i,'予定ID':id,'日区分':'当日','時刻':time,'並び順':i+1,
      scope:'当日進行','種別':'予定','内容':title,'担当':assigned,'場所ID':i<5||i===11?'P001':'','有効':true}));
    let seq=0, mic='G001';
    function stage(kind,title,details) {
      seq++;
      records.push({'項目ID':'WIN-T'+seq,'予定ID':id,'日区分':'当日','並び順':seq,scope:'ステージ進行',
        '種別':kind,'内容':title,'有効':true,stageJSON:JSON.stringify(details)});
    }
    function song(i,changes) {
      stage('曲',songs[i][0],{layoutId:layouts.find(l=>l.id==='WIN-L'+i)?.id||'',changes});
    }
    function mc(n,title,prepare=[]) {
      stage('MC',mcLines.find(c=>c.label===title).text,{speakers:[member(n)],microphones:[{label:'マイク1',from:mic,to:member(n)}],prepare:prepare.map(member)});
      mic=member(n);
    }
    song(0,'最初の配置を確認');
    mc(3,'ごあいさつ・1曲目の紹介');
    mc(8,'ディズニーメドレーの紹介',[1,4,5]);
    song(1,'木琴とグロッケンの担当交代');
    song(2,'メドレー内で担当交代');
    mc(11,'クリスマスの曲を紹介',[1,6]);
    song(3,'担当の記載なし。配置は要確認');
    song(4,'木琴・グロッケン・ドラムを準備');
    mc(6,'最後の曲とサンタの紹介',[11,1]);
    song(5,'トライアングルを追加');
    mc(9,'終演のごあいさつ');
    mc(1,'アンコールの紹介',[3,6]);
    song(6,'木琴とグロッケンの担当交代');
    h.admin('admin_save_timeline_items',{records});
    addPractices(h);
    h.admin('admin_publish_month',{monthId:month});
    return h;
  }
  // A second rehearsal is opt-in. Keep its date, venue and movement times
  // out of the public bundle. Never accept arbitrary event data from a URL.
  const extraId='WINTER-ENCORE';
  const shortNarration='サンタのナレーションで演奏開始。2番のあと、テンポが落ちて約4小節後に掛け合いを再開。出演者、続いて客席と一緒にサンタを起こし、シンバルの合図で元のテンポへ。';
  // One fixed, anonymised script. The private URL fragment holds the key,
  // never the published code, query string, or local snapshot.
  const sealedScript='8uf5xdbXUSdgDCuPGDBv5mJoFDcplS+kvlFDGRtyI6EhiR57CpsN5gVWSNHQQaHPAAEl4B/ZOHqEPEtVUCxm+hiEnq6NrNvZV/3HzRTWqHfHgt/K3GGNEeyT03JTw63hgSKiRu1SJhaAzuErQGAyQbNp6jIFqBz/+609jgTKpQ4k8Efb3/imWlKzxNUyOojOnOKQKcrKwtCzXXXeOhqSco37H9Bb/hDHEk9Km152uLYOoYrnBtsZ+U2T9Qic7g7uBUiiBBuN7f9VzncMkp6Td1tP+6Bv46bD3Iv1fCYTMO7HobNpg7rN5VPjkz9EvQ4mn/9yX1Z39/YJdHDkkYlGBMMQCfxxJOCbBbbwzDweQlFT4I2c99raFJdabM+J8Kf5Iapvm5hy9Uxc+PCuN3PWfZK9GjW3BM4KDqZWmpsqx4EFSjz+X7KJbJXIFmbqUyLmBNZUA1KRWh9GW7OLRY3JanPxNry6HgL7k4PZDse8lP1AqWY0kPssxKBhbOaO5SyWgcrkun/073s7NzK/sr1C5b1clBGYIhhx42YGe+1T0s6nYYy8LSVm7n22cxviAUpp3chl6nCjzaGoJG4KtdZ1JWICJWONAsznSSqZO4swCyQtDSrDKSYkNOi64IuvTQcuVyCpo2n7wrIh+1NBprjcAmOMtLPVHZHOUP+6Sgg3yoeHPGWlEtRJdcKOwUwmRH8DovMe5XBiQ8BI99Dm1pwJgVMQQrjY5earp94273QqiVM9vWZd3/f8dsuDNKxydtlh/MsxoYnYY8GTt9Mb8iwddFP9oBYSFoqcQMBaWTKjXv7sP0Xgo9+ioJL5O5l0teUzSvNCYGuEEbKGhDUlW0tuky28IikrV7Ajuy4EggAbSyLzn1oqvrJfNFembRzF1r+7uKJsjvq1ivNZugZrmRSuQeiMq6Ink+Q2rf60bWZDdcegXoO79HJM6GeLuHuuVZA3aUWKaVHD4STGj70988o7rEG9UJ3Jq5+7IR+EvNKG2Ig1ruyvdRvhDeWSdLJF352JY5q0sGNYh4HY2WvP2kWh08WrD6i00OvtcqKQ6rmrTHyPmACrvZW6nc2ydzn/eq1GRwBR6tE8CAK6S5R8vRdVfu3wR0bLn6kSSG0EGMYiq1s0M8dq2Wf6iuE153rvWLPGRHqMUrZ18YeCAhamW4iT961TO5xY0ASokpTFJrbWkzVqyCHOIIpZSR/36p0CcHBZyCqGq9xscSQWOddyALwqL6XfnlbB9PHBG1096c0uesUqR9CncHvKHT99NABwC58bSvrf56Yk6oVhCcI/B014UI41kXRyANXWQfZl+4kepgmrRGLMdIES7jM4h+BUVmc3WdsKDEeWqWWQgzwmrouJpwm6ttTXXmAe0c0lvoQsOdXa5GoKJ5XpS4decq2sHri6BNsVinqyaExmJXnfqWrbuSAZBIBjSXxVsRmUclbcrl3pmeeW4UVbUj0/pg0/UWKz9lfxzZJv9tM2hFOP1ny0VZB5nPRfh8Tn6P3L9Guf5CKJxJnuLc2uWGLBYFwn2Eq/e0SG7jmZ7DLflIWY2jHwHrLQS8sgRZl18DINI5YoeK835MvjFISws5gWtV91A3+yGTeW8ndM1DOGoo7Mh3IMB4pWgWAdImyiK8RxODvyfIEk6q7I';
  async function readScript(token,voices){
    const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
    try{
      const packed=bytes(sealedScript);
      const key=await crypto.subtle.importKey('raw',bytes(token.replace(/-/g,'+').replace(/_/g,'/')),'AES-GCM',false,['decrypt']);
      const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:packed.slice(0,12)},key,packed.slice(12));
      const script=JSON.parse(new TextDecoder().decode(data));
      if(voices){
        const parts=bytes(voices.replace(/-/g,'+').replace(/_/g,'/'));
        const names=await crypto.subtle.decrypt({name:'AES-GCM',iv:parts.slice(0,12),
          additionalData:new TextEncoder().encode('winter-santa-speakers')},key,parts.slice(12));
        script.names=new TextDecoder().decode(names).split('|');
      }
      return script;
    }catch{throw Error('台本のリンクを最後まで開いてください。保存内容は変更していません。');}
  }
  async function linkedShow() {
    if(trial || !adminPage || !location.hash.startsWith('#show=')) return;
    const [fragment,voices,extra]=location.hash.slice(6).split('.');
    if(extra!==undefined || voices!==undefined && (!voices || voices.length>180 || fragment.length!==43))
      throw Error('台本のリンクを最後まで開いてください。');
    const script=fragment.length===43?await readScript(fragment,voices):null;
    const token=script?.schedule||fragment;
    if(token.length>256) throw Error('本番のリンクを確認してください。');
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
    if(Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')!=='ad4de81a8504a9cdfb1a5616207b33910df74b279ecd8ae60a4adde95eac4034')
      throw Error('本番のリンクが途中で切れているか、内容が異なります。');
    const raw=atob(token.replace(/-/g,'+').replace(/_/g,'/'));
    const [date,title,venue,times]=new TextDecoder().decode(Uint8Array.from(raw,c=>c.charCodeAt(0))).split('|');
    return {date,title,venue,t:times.match(/.{4}/g).map(v=>v.slice(0,2)+':'+v.slice(2)),script:script?.rows,names:script?.names};
  }
  function addDialogue(h,script,demoNames){
    const marker=extraId+'-DIALOGUE-V1';
    if(!script || h.properties.has(marker))return false;
    const db=h.context;
    const stage=h.admin('admin_bootstrap').timelineItems.filter(r=>r['予定ID']===extraId && r.scope==='ステージ進行' && r['有効']!==false)
      .sort((a,b)=>a['並び順']-b['並び順']);
    const intro=stage.find(r=>r['項目ID']===extraId+'-T9');
    const song=stage.find(r=>r['項目ID']===extraId+'-T10');
    if(!song || song['種別']!=='曲' || song['内容']!==songs[5][0])
      throw Error('対象の曲が変更または削除されています。元の本番は変更していません。');
    const roster=new Map(db.readTable_('m_members').map(m=>[m['子どもID'],m]));
    const players=[5,10];
    const demo=players.every(i=>{
      const m=roster.get(member(i));
      return m && db.asBoolean_(m['在籍']) && m['氏名']===demoNames[i-1];
    });
    const names=demo?players.map(i=>demoNames[i-1]):['話者A','話者B'];
    names.push('2人');
    const lines=script.map(([speaker,line,note],i)=>{
      const text=names[speaker]+'　'+line;
      if(!note)return text;
      const cue='【'+note+'】';
      return i===0||i===3?cue+'\n'+text:text+'\n'+cue;
    });
    const replace=intro?.['種別']==='MC' && intro['内容']===shortNarration;
    const firstId=replace?intro['項目ID']:extraId+'-INTRO';
    const secondId=extraId+'-DIALOGUE';
    const make=(id,text,base)=>{
      const details=JSON.parse(base?.stageJSON||'{}');
      if(!details.speakers?.length)details.speakers=demo?players.map(member):[];
      return {...(base||song),'項目ID':id,'種別':'MC','内容':text,stageJSON:JSON.stringify(details),
        ...(!base?{'担当':'','担当自由入力':'','持ち物':'','注意点':'','場所ID':''}:{})};
    };
    const before=make(firstId,lines.slice(0,3).join('\n'),replace?intro:null);
    const after=make(secondId,lines.slice(3).join('\n'));
    // Only the unchanged placeholder is replaced. Keep custom cues and all
    // other edits, including draft/public separation and the existing song ID.
    const ordered=stage.filter(r=>!replace || r!==intro);
    ordered.splice(ordered.indexOf(song),1,before,song,after);
    const edits=[];
    ordered.forEach((r,i)=>{
      if(r===before || r===after || Number(r['並び順'])!==i+1)edits.push({...r,'並び順':i+1});
    });
    db.appendObjects_('timeline_items',edits);
    h.properties.set(marker,firstId);
    return true;
  }
  function addShow(h,{date,title,venue,t,script},demoNames) {
    const db=h.context;
    const rows=db.readTable_('sessions');
    const key=extraId;
    const own=rows.filter(s=>s['予定ID']===key).at(-1);
    if(own){
      if(own['確定状態']==='削除') throw Error('この見本は削除済みです。再登録はしていません。');
      return addDialogue(h,script,demoNames);
    }
    if(rows.some(s=>s['日付']===date)) throw Error('同じ日付の記録があるので、追加せずに残しました。「予定・当番」を確認してください。');
    const event={'予定ID':key,'月ID':month,'日付':date,'種別':'本番','場所ID':'P001','集合場所ID':'P001',
      '集合':t[0],'開始':t[10],'終了':t[11],'解散':t[14],'実施有無_am':'実施',staffing_am:'未定','実施有無_pm':'なし',
      '備考':'出演 '+t[10]+'〜'+t[11]+' ／ 当日表 '+t[9]+'〜'+t[10]+'。開始時刻は要確認。'};
    h.admin('admin_save_sessions',{records:[event]});
    h.admin('admin_save_event',{records:[{'予定ID':key,'本番名':title+' クリスマスコンサート（見本）','会場':venue,
      '衣装':'緑のパーカー・黒ズボンを着て集合','子どもの持ち物':'水分',
      '全体連絡':'楽器を音楽室へ戻し次第、解散。担当は架空名、立ち位置は仮です。'}]});
    const equipment='グロッケン2台、卓上木琴2台、スタンドシロフォン1台、シンバル2台、スネア、小物楽器、ウィンドチャイム、木琴スタンド3台';
    const days=['学校集合','リハーサル','楽器を1階へ降ろす','車に楽器を積む',venue+'へ移動',
      venue+'着・楽器搬入','楽器セッティング','待機','昼食','本番欄の記載は '+t[9]+'〜'+t[10]+'（要確認）',
      '出演開始','出演終了','終演後、学校へ移動','学校着','楽器を音楽室へ戻し次第、解散'];
    const records=days.map((text,i)=>({'予定ID':key,'項目ID':key+'-D'+i,'日区分':'当日','時刻':t[i],'並び順':i+1,
      scope:'当日進行','種別':'予定','内容':text,'有効':true,'場所ID':i<4||i>=13?'P001':'',
      '持ち物':i===3?equipment:'',stageJSON:JSON.stringify(i>=5&&i<=11?{placeText:venue}:{})}));
    // Numbers refer only to the winter demo roster. Do not assign a changed roster.
    const parts=[[0,[3,1],[2,6],[7,8]],[1,[2,6,3],[5,1],[]],[2,[6,4,1],[5,2],[]],
      [4,[7,8,3],[2],[1]],[5,[3,1,5],[6,4],[2]]];
    const roster=new Map(db.readTable_('m_members').map(m=>[m['子どもID'],m]));
    const demo=Array.from({length:8},(_,i)=>roster.get(member(i+1))).every((m,i)=>
      m && db.asBoolean_(m['在籍']) && m['氏名']===demoNames[i]);
    const layouts=demo?parts.map(([index,...players])=>{
      const l=makeLayout([songs[index][0],...players],index);
      return {...l,sessionId:key,id:key+'-L'+index};
    }):[];
    if(layouts.length)h.admin('admin_save_layouts',{records:layouts});
    let order=0;
    function stage(kind,text,details={}){
      records.push({'予定ID':key,'項目ID':key+'-T'+(++order),'日区分':'当日','並び順':order,scope:'ステージ進行',
        '種別':kind,'内容':text,'有効':true,stageJSON:JSON.stringify(details)});
    }
    function play(i,changes=''){
      stage('曲',songs[i][0],{layoutId:layouts.find(l=>l.id===key+'-L'+i)?.id||'',changes});
    }
    function say(n,text){stage('MC',text,{speakers:demo&&n?[member(n)]:[]});}
    play(0);say(8,mcLines[0].text);say(6,mcLines[1].text);
    play(1);play(2);
    say(7,'今日はクリスマスなので、クリスマスソングを演奏します。まずはジングルベルです。お聞きください。');
    play(4);say(5,mcLines[3].text);
    say(0,shortNarration);
    play(5,'ナレーションとシンバルの合図を確認');
    say(4,mcLines[4].text);say(1,mcLines[5].text);play(6,'配置・担当は未確認');say(0,'ありがとうございました！');
    h.admin('admin_save_timeline_items',{records});
    addDialogue(h,script,demoNames);
    // Share just this sample among local preview roles. Never publish the whole month.
    if(db.publishedMonths_().some(m=>m['月ID']===month)){
      db.appendObjects_('sessions',[{...db.readTable_('sessions').find(s=>s['予定ID']===key),'確定状態':'公開'}]);
    }
    return true;
  }
  function stageMap() {
    const section=document.createElement('section');
    section.className='card';
    const title=document.createElement('h3');
    title.textContent='12月19日 ｜ 楽器の基本配置';
    const link=document.createElement('a');
    link.href='winter-stage.svg';
    link.target='_blank';
    link.rel='noopener';
    const img=document.createElement('img');
    img.src=link.href;
    img.width=1200;
    img.style.cssText='display:block;width:100%;height:auto;margin:8px 0';
    img.alt='下が客席。手前に木琴2台、奥にグロッケン2台と木琴1台、右にシンバル2台・スネア・チャイム。';
    link.append(img,'図を拡大 ↗');
    const note=document.createElement('small');
    note.textContent='元の表の図形から再現。曲別の奏者の位置は仮配置です。';
    section.append(title,link,document.createElement('br'),note);
    return section;
  }
  // The winter show uses one stage. Layout pairs hold only the cast for each song.
  const defaults = [
    ['ビブラフォン',1,1],['トライアングル',3,1],['ドラム2',7,1],
    ['グロッケン1',1,2],['グロッケン2',3,2],['木琴3',5,2],['ドラム1',7,2],
    ['木琴1',2,3],['木琴2',4,3]
  ];
  let stations=defaults,stageWidth=4;
  function loadBase(saved) {
    if (!saved) {stations=defaults;stageWidth=4;return;}
    const data=JSON.parse(saved);
    const rows=Array.isArray(data)?data:data?.stations;
    const width=Array.isArray(data)?4:data?.width;
    if (!Array.isArray(rows) || !rows.length || !Number.isInteger(width) || width<4 || width>12 || rows.length>width*6 ||
      !rows.every((r,i)=>Array.isArray(r) && r.length===3 &&
        typeof r[0]==='string' && r[0].trim() && r[0].length<=40 &&
        Number.isInteger(r[1]) && r[1]>=1 && r[1]<width*2 &&
        Number.isInteger(r[2]) && r[2]>=1 && r[2]<=6 &&
        !rows.slice(0,i).some(o=>o[0]===r[0] || (o[2]===r[2] && Math.abs(o[1]-r[1])<2))))
      throw Error('基本配置を読み込めません。');
    stations=rows;stageWidth=width;
  }
  function position(x,y,width=stageWidth) { return {x:width===4?x*12.5:5+90*(x-1)/(width*2-2),y:(y-1)*14+7}; }
  function applyBase(draft,layouts,editor,width) {
    const source=layouts.filter(l=>l.sessionId===id && l.active!==false);
    if (!source.length) return false;
    const mapping=new Map(draft.filter(s=>s.original).map(s=>[s.original,s]));
    const previous=new Set(stations.map(([name])=>name));
    const next=draft.map(s=>[s.name,s.x,s.y]);
    const changes=source.map(layout=>{
      const items=layout.items.map(i=>({...i}));
      const removed=new Set();
      for (const instrument of items) {
        if (instrument.kind!=='instrument' || !previous.has(instrument.label)) continue;
        const player=BandShared.layoutModel.pairedPerson(layout,instrument);
        const slot=mapping.get(instrument.label);
        if (!slot) {
          removed.add(instrument.id);
          if (player) removed.add(player.id);
          continue;
        }
        const pos=position(slot.x,slot.y,width);
        if (player) Object.assign(items.find(i=>i.id===player.id),pos);
        Object.assign(instrument,{label:slot.name,x:pos.x,y:pos.y+13});
      }
      return {layout,items:items.filter(i=>!removed.has(i.id))};
    });
    if (!editor.applyBase(changes,{width,stations:next})) return false;
    stations=next;stageWidth=width;
    return true;
  }
  const selected = new Map();
  function node(tag,css,text) {
    const el=document.createElement(tag);
    if (css) el.className=css;
    if (text!=null) el.textContent=text;
    return el;
  }
  function cast(layout) {
    const map=new Map();
    for (const p of layout?.items||[]) {
      if (p.kind!=='person') continue;
      const instrument=BandShared.layoutModel.pairedInstrument(layout,p.id);
      if (instrument) map.set(instrument.label,p);
    }
    return map;
  }
  // Keep names readable on a narrow screen. The miniature also pans a fully occupied stage.
  function stageView(grid) {
    const root=node('div','stage-view'),pane=node('div','stage-pane');
    const map=node('div','stage-map'),frame=node('div','stage-frame');
    const hint=node('div','stage-hint','全体図をタップして左右に移動');
    pane.append(grid);root.append(hint,map,pane);
    map.tabIndex=0;map.setAttribute('role','slider');
    map.setAttribute('aria-label','配置図の表示位置');
    function sync() {
      const total=pane.scrollWidth||1,range=total-pane.clientWidth;
      frame.style.width=100*pane.clientWidth/total+'%';
      frame.style.left=100*pane.scrollLeft/total+'%';
      map.setAttribute('aria-valuenow',String(range>0?Math.round(100*pane.scrollLeft/range):0));
    }
    pane.onscroll=sync;
    function pan(e) {
      const r=map.getBoundingClientRect();
      pane.scrollLeft=(e.clientX-r.left)/r.width*pane.scrollWidth-pane.clientWidth/2;
      sync();
    }
    map.onpointerdown=e=>{map.setPointerCapture(e.pointerId);pan(e);};
    map.onpointermove=e=>{if(map.hasPointerCapture(e.pointerId))pan(e);};
    map.onkeydown=e=>{
      if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
      e.preventDefault();pane.scrollLeft+=e.key==='ArrowLeft'?-80:80;
    };
    let active;
    function reveal() {
      if (!pane.clientWidth) return;
      if (active) {
        const a=active.getBoundingClientRect(),p=pane.getBoundingClientRect();
        if (a.left<p.left || a.right>p.right) pane.scrollLeft+=(a.left+a.right-p.left-p.right)/2;
      }
      sync();
    }
    if (window.ResizeObserver) new ResizeObserver(reveal).observe(pane);
    function refresh(width,rows) {
      const cols='repeat('+width*2+',minmax(0,1fr))';
      grid.style.gridTemplateColumns=cols;
      grid.style.minWidth=width>4?width*80+'px':'0';
      hint.hidden=map.hidden=width===4;
      map.replaceChildren();
      active=grid.querySelector('.is-mine,[aria-pressed=true]');
      if (width===4) return;
      map.style.gridTemplateColumns=cols;
      map.style.gridTemplateRows='repeat('+rows+',1fr)';
      for (const tile of grid.children) {
        const mark=node('span',tile===active?'current':'');
        mark.style.gridColumn=tile.style.gridColumn;mark.style.gridRow=tile.style.gridRow;
        map.append(mark);
      }
      map.append(frame);reveal();
    }
    return {root,refresh};
  }
  function fixedBoard(layout,personId,edit) {
    const group=node('div','winter-board');
    const assignments=cast(layout);
    const positions=[];
    const grid=node('div','winter-grid');
    grid.setAttribute('aria-label','楽器配置・下が客席');
    grid.style.gridTemplateRows='repeat('+Math.max(3,...stations.map(s=>s[2]))+',minmax(88px,auto))';
    for (const [label,x,y] of stations) {
      const player=assignments.get(label);
      const self=!!personId && player?.memberId===personId;
      if (self) positions.push(label);
      const box=node(edit?'button':'div','winter-place'+(self?' is-mine':''));
      box.style.gridColumn=x+' / span 2';
      box.style.gridRow=String(y);
      const name=player?.label||'—';
      box.append(node('span','winter-instrument',label),node('strong','winter-name',name));
      if (self) box.append(node('span','winter-badge','★ 自分'));
      if (edit) {
        box.type='button';
        box.setAttribute('aria-label',label+'の担当を変更　'+name);
        box.onclick=()=>edit(label,player);
      }
      grid.append(box);
    }
    if (personId) {
      const text=positions.length?'★ 自分の位置　'+positions.join('・'):
        !layout?'この曲の担当は未設定です':'この曲での楽器の割り当てはありません';
      group.append(node('p','winter-position',text));
    }
    const view=stageView(grid);
    view.refresh(stageWidth,Math.max(3,...stations.map(s=>s[2])));
    group.append(node('div','winter-back','ステージ奥'),view.root,node('div','winter-front','客席側'));
    if(!edit && window.MapView)window.MapView.fixed(group,grid,layout?.name||'配置図');
    const extra=[...assignments].filter(([key])=>!stations.some(([name])=>key===name));
    if (extra.length) group.append(node('p','muted','配置未定　'+extra.map(([k,p])=>k+'：'+p.label).join('、')));
    return group;
  }
  function songBoard(items,layouts,personId='',editor=null,printSong=null) {
    const list=items.filter(t=>t.kind==='曲').sort(BandShared.stageOrder);
    const section=node('section','card winter-switch');
    section.id='personal-layout';
    if (!list.length) { section.append(node('p','','曲の登録がありません。')); return section; }
    const key=editor?'admin':'family-'+personId;
    const findLayout=t=>layouts.find(l=>l.active!==false&&l.sessionId===id&&l.id===t.stage.layoutId);
    const start=list.find(t=>t.id===selected.get(key)) || list.find(t=>t.id===params.get('song')) ||
      list.find(t=>personId && findLayout(t)?.items.some(p=>p.memberId===personId)) || list[0];
    let index=list.indexOf(start);
    const controls=node('div','winter-controls');
    function arrow(label,offset) {
      const b=node('button','',offset===1?'›':'‹');
      b.type='button';b.setAttribute('aria-label',label);
      b.onclick=()=>{index+=offset;draw();};return b;
    }
    const prev=arrow('前の曲',-1),next=arrow('次の曲',1);
    const picker=node('select');
    picker.setAttribute('aria-label','曲を選ぶ');
    list.forEach((item,i)=>picker.add(new Option((i+1)+'　'+item.title,i)));
    picker.onchange=()=>{index=picker.selectedIndex;draw();};
    controls.append(prev,picker,next);
    const display=node('div');
    if (editor) {
      const open=node('button','base-open','楽器の位置を編集（全曲共通）');
      open.type='button';
      const result=node('p','muted');
      result.setAttribute('role','status');
      open.onclick=()=>window.editWinterStage({
        stations,width:stageWidth,layouts:layouts.filter(l=>l.sessionId===id && l.active!==false),
        apply(draft,width) {
          if (!applyBase(draft,layouts,editor,width)) return false;
          result.textContent='全曲に適用しました。上の「下書きを保存」で保存してください。';
          draw();
          return true;
        }
      });
      section.append(open,result);
    }
    section.append(node('h2','',editor?'担当者を変更（選んだ曲だけ）':'曲ごとの立ち位置'),controls);
    if (editor) section.append(node('p','muted','図の楽器をタップすると担当者を変更できます。'));
    section.append(display);
    const foot=node('details','family-notes');
    foot.append(node('summary','',printSong?'見本の楽器配置図を開く':'元の楽器配置と見比べる'),stageMap());
    section.append(node('small','muted','下が客席です。楽器の位置は全曲共通で、担当は曲ごとに変わります。'),foot);
    function draw() {
      const item=list[index];
      selected.set(key,item.id);
      picker.selectedIndex=index;prev.disabled=!index;next.disabled=index===list.length-1;
      const layout=findLayout(item);
      const assignments=cast(layout);
      const custom=layout && (layout.items.length!==assignments.size*2 ||
        [...assignments.values()].some(p=>!p.memberId));
      display.replaceChildren(node('strong','winter-song',item.title));
      function edit(label,player) {
        const dialog=node('dialog','winter-editor');
        const choice=node('select');
        choice.setAttribute('aria-label','担当する子ども');
        choice.add(new Option('担当なし',''));
        const assigned=cast(layout);
        editor.members.forEach(m=>{
          const current=[...assigned].find(([,p])=>p.memberId===m['子どもID']);
          choice.add(new Option(m['氏名']+(current?'（'+current[0]+'）':''),m['子どもID']));
        });
        choice.value=player?.memberId||'';
        const note=node('p','muted');
        const ok=node('button','primary','変更する');
        const cancel=node('button','','キャンセル');
        ok.type=cancel.type='button';
        function describe() {
          const other=[...assigned].find(([k,p])=>k!==label && p.memberId===choice.value);
          ok.disabled=choice.value===(player?.memberId||'');
          note.textContent=other?(player?other[0]+'と担当を入れ替えます。':other[0]+'から移動します。'):'この曲だけを変更します。';
        }
        choice.onchange=describe;describe();
        cancel.onclick=()=>dialog.close();
        ok.onclick=()=>{
          if (ok.disabled) return;
          const other=[...assigned].find(([k,p])=>k!==label && p.memberId===choice.value);
          if (other) player?assigned.set(other[0],player):assigned.delete(other[0]);
          const member=editor.members.find(m=>m['子どもID']===choice.value);
          if (member) assigned.set(label,{memberId:choice.value,label:member['氏名']});
          else assigned.delete(label);
          const pairs=[];
          for (const [instrument,p] of assigned) {
            const station=stations.find(([k])=>k===instrument);
            const {x,y}=station?position(station[1],station[2]):p;
            const code='W'+pairs.length;
            pairs.push({id:code,kind:'person',label:p.label,memberId:p.memberId||'',x,y},
              {id:'PAIR-'+code,kind:'instrument',label:instrument,memberId:'',x,y:Math.min(90,y+13)});
          }
          editor.update(item,layout,pairs);
          dialog.close();draw();
        };
        dialog.append(node('h2','',label+'の担当'),node('p','',item.title),choice,note,cancel,ok);
        section.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
      }
      if (editor) display.append(node('p','muted',custom?'個別に編集した配置があるため、この曲は表示のみです。':'楽器をタップして担当を変更。保存後、テスト版で月を公開すると個人カードに反映されます。'));
      if (printSong) {
        const one=node('button','tp-single','この曲の配置図だけ印刷');
        one.type='button';one.onclick=()=>printSong(item,one);
        display.append(one,node('p','map-legend','「—」は担当者が未設定の楽器です。'));
      }
      display.append(fixedBoard(layout,personId,editor&&!custom?edit:null));
    }
    draw();return section;
  }
  function bottomMenu(admin) {
    const tabs=document.getElementById('tabs');
    const workspace=document.getElementById('workspace');
    const menu=node('nav','winter-bottom');
    menu.setAttribute('aria-label','画面下のメニュー');
    const icons={
      home:'M3 10 12 3l9 7v10H15v-7H9v7H3Z',
      date:'M4 5h16v16H4ZM8 3v4m8-4v4M4 10h16M8 14h2m4 0h2m-8 3h2',
      answer:'M5 4h14v17H5ZM9 4V2h6v2M8 12l3 3 5-6',
      music:'M9 17V6l11-3v11M9 9l11-3M9 17a3.5 2.7 0 1 1-7 0 3.5 2.7 0 1 1 7 0M20 14a3.5 2.7 0 1 1-7 0 3.5 2.7 0 1 1 7 0',
      scores:'M3 3h18v18H3ZM7 8h10M7 12h10M7 16h5',
      manage:'M3 6h4m4 0h10M3 12h11m4 0h3M3 18h4m4 0h10M7 4h4v4H7ZM14 10h4v4h-4ZM7 16h4v4H7Z'
    };
    const links=teacher ? [['参加可否','answer'],['予定確認','date'],['本番','music']] : admin ? [['予定・当番','date'],['本番準備','music'],['管理','manage']] :
      [['出欠回答','answer'],['予定','date'],['本番','music']];
    // Keep the active view mounted so returning home never clears an edit.
    const home=node('section','winter-home');
    home.hidden=true;
    const brand=node('div','home-brand');
    const logo=node('img'); logo.src='icons/icon-192.png'; logo.alt='';
    const heading=node('h1','','平沼マーチング');
    heading.setAttribute('aria-label','平沼マーチング　'+(teacher?'先生':admin?'管理者':'保護者')+'ホーム');
    brand.append(logo,heading,node('small','',trial?'入力テスト':'テスト版'));
    document.body.insertBefore(brand,document.querySelector('body > header'));
    const notice=document.querySelector('details.preview-notice, details.demo');
    const origin=document.createComment('preview settings');
    notice?.before(origin);
    heading.tabIndex=-1;
    const resume=node('button','home-resume','未保存の入力があります。元の画面に戻る');
    resume.type='button';
    home.append(resume);
    const sample=window.WinterSample;
    const status=node('div','dash-status');
    const news=node('section','dash-card');
    const title=node('div','dash-title');
    title.append(node('h2','','お知らせ'));
    const posts=node('div'), history=node('details','dash-card dash-history');
    news.append(title);
    if (admin) {
      const open=node('button','dash-add','＋ 作成');
      open.type='button';
      const form=node('form','dash-form'), input=node('textarea');
      input.placeholder='例　次の練習は水筒を持参してください';
      input.setAttribute('aria-label','お知らせの内容');
      input.maxLength=240;
      input.required=true;
      const send=node('button','','掲載する'), error=node('p');
      error.setAttribute('role','alert');
      form.hidden=true;
      open.onclick=()=>{
        form.hidden=!form.hidden;
        open.textContent=form.hidden?'＋ 作成':'閉じる';
        open.setAttribute('aria-expanded',String(!form.hidden));
        if (!form.hidden) input.focus();
      };
      form.onsubmit=e=>{
        e.preventDefault();
        if (!input.value.trim()) { error.textContent='内容を入力してください。';return; }
        try { sample.announce(input.value); }
        catch { error.textContent='掲載できません。端末の保存設定を確認してください。';return; }
        input.value=''; error.textContent=''; open.click(); drawFeed(); open.focus();
      };
      window.addEventListener('beforeunload',e=>{if (input.value.trim()) {e.preventDefault();e.returnValue='';}});
      form.append(input,node('small','','240文字まで。同じブラウザの全役割に表示されます。'),send,error);
      title.append(open); news.append(form);
    }
    news.append(posts);
    const musicOptions=node('button','music-options','楽譜の設定・見本');
    musicOptions.type='button';
    musicOptions.setAttribute('aria-haspopup','dialog');
    musicOptions.onclick=()=>PracticeMusic.settings();
    const library=node('div','home-music '+(teacher?'quiet':admin?'staff':'family'));
    home.append(status);
    if (!trial) home.append(library);
    if (trial) home.append(musicOptions);
    home.append(history);
    const stamp=at=>new Date(at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
    function drawFeed() {
      posts.replaceChildren();
      history.replaceChildren(node('summary','','最近の更新'));
      history.hidden=true;
      let feed;
      try { feed=sample.bulletin(); }
      catch { posts.append(node('p','','保存内容を読み込めませんでした。')); return; }
      function list(container,rows,limit,empty) {
        if (!rows.length) container.append(node('p','dash-muted',empty));
        const more=node('details');
        more.append(node('summary','','以前の記録を見る'));
        rows.forEach((item,i)=>{
          const row=node('div','dash-entry');
          row.append(node('time','',stamp(item.at)),node('span','',item.text||item.label));
          (i<limit?container:more).append(row);
        });
        if (rows.length>limit) container.append(more);
      }
      list(posts,feed.posts,1,'お知らせはありません。');
      history.hidden=!feed.updates.length;
      list(history,feed.updates,4,'予定の公開や回答の保存などがここに表示されます。');
    }
    window.addEventListener('storage',()=>{if(!home.hidden) drawFeed();});
    function drawStatus() {
      status.replaceChildren();
      const {monthId,data,sessions,summary,missing,pending}=sample.homeData();
      const today=new Date(Date.now()+32400000).toISOString().slice(0,10);
      const days=sessions.filter(s=>s['実施有無_am']!=='なし'||(s['種別']!=='本番'&&s['実施有無_pm']!=='なし'))
        .sort((a,b)=>a['日付'].localeCompare(b['日付']));
      const future=days.filter(s=>s['日付']>=today);
      const date=s=>new Date(s['日付']+'T12:00:00+09:00').toLocaleDateString('ja-JP',{month:'long',day:'numeric',weekday:'short',timeZone:'Asia/Tokyo'});
      const context=[monthId?monthId.replace('-','年')+'月':'',data.household?.['家庭名']||data.teacher?.['氏名']].filter(Boolean);
      const month=node('div','dash-month');
      context.forEach(text=>month.append(node('span','',text)));
      status.append(month);
      function card(label,main,detail,index,accent='') {
        const b=node('button','dash-link '+accent);
        b.type='button'; b.onclick=()=>{ if (teacher) sample.targetMonth(index); navigate(index); };
        b.append(node('small','',label),node('strong','',main));
        if (detail) b.append(node('span','',detail));
        status.append(b); return b;
      }
      const next=future[0];
      const deadline=data.months.find(m=>m['月ID']===monthId)?.[teacher?'先生入力締切':'保護者入力締切'];
      const event=s=>(data.performances?.events||data.events||[]).find(e=>e['予定ID']===s['予定ID']);
      const details=s=>[s['開始']&&s['終了']?s['開始']+'〜'+s['終了']:'時間未定',event(s)?.['会場']||
        (data.places||data.masters?.places||[]).find(p=>p['場所ID']===s['場所ID'])?.['名称']||'場所未定'].join('　');
      const shows=days.filter(s=>s['種別']==='本番'&&(admin||event(s)));
      const show=shows.find(s=>s['日付']>=today)||shows.at(-1);
      const goShow=()=>{
        if(teacher)sample.targetMonth(3);
        else sample.selectShow(show['予定ID']);
        navigate(admin?2:3);
      };
      const schedule=node('section','home-plan');
      status.append(schedule);
      if(next){
        const isShow=show===next;
        const main=card('次の予定',date(next)+'　'+(isShow&&event(next)?.['本番名']||next['種別']),details(next),admin?1:2,'schedule');
        if(isShow)main.onclick=goShow;
        schedule.append(main);
      }else schedule.append(node('p','dash-muted','この月の今後の予定はありません。'));
      if(admin){
        const count=sample.badgeCount();
        if(count){
          const remind=card('今月の未回答',count+'家庭','一覧・LINE文面',1,'attention');
          remind.onclick=()=>{
            navigate(1);
            const panel=document.getElementById('reminder');
            if(panel){panel.open=true;panel.scrollIntoView({block:'start'});}
          };
          schedule.append(remind);
        }
        if(next||deadline){
          const fold=node('details','home-breakdown');
          fold.append(node('summary','',next?'出欠・当番の内訳'+(deadline?'　締切 '+deadline:''):'回答締切 '+deadline));
          if(next){
            const stats=summary(next);
            const counts=stats.periods.map(p=>p.label+' '+p.pending.length+'名').join(' / ');
            const gaps=stats.periods.filter(p=>!p.assigned.length).map(p=>p.label);
            const duty=stats.shortage?'自主練の当番 あと'+stats.shortage+'名':gaps.length?'当番未割当　'+gaps.join('・'):'当番割当済み';
            if(stats.shortage||gaps.length)fold.firstElementChild.append(node('small','home-gap',stats.shortage?'あと'+stats.shortage+'名':'当番未割当'));
            const offers=stats.shifts.map(p=>p.label+' '+p.pending.length+'家庭').join(' / ');
            fold.append(card(date(next)+'の出欠未回答',counts,duty+(offers?'\n当番可否の未回答\n'+offers:''),1));
          }
          const settings=card('保護者の回答締切',deadline||'設定なし','',3);
          settings.onclick=()=>{navigate(3); sample.openDeadline();};
          fold.append(settings);schedule.append(fold);
        }
      }else{
        const todo=future.filter(s=>teacher?missing(s).length:pending(s));
        if(todo.length){
          const when=todo[0]===next?'':date(todo[0])+'　';
          const label=teacher?'参加可否':'出欠・当番';
          const detail=when+label+(todo.length>1?'（ほか'+(todo.length-1)+'日）':'');
          schedule.append(card('未回答',detail,'回答する',1,'attention'));
          const note=[teacher?'未回答の時間帯　'+missing(todo[0]).join('・'):'',deadline?'回答締切 '+deadline:''].filter(Boolean);
          if(note.length)schedule.append(node('p','home-due',note.join('　')));
        }else if(future.length)schedule.append(node('p','dash-done',resume.hidden?'今後の予定は回答済みです':'入力内容を保存してください'));
      }
      if(parentPage){
        const duty=future.flatMap(s=>data.dutyAssignments.filter(d=>d.own&&d['予定ID']===s['予定ID'])
          .map(d=>date(s)+' '+[d['区分']?.split('-')[0],d['役割']].filter(Boolean).join(' ')));
        if(duty.length)schedule.append(card('ご家庭の当番',duty[0],duty.slice(1).join('、'),2));
      }
      status.append(news);
      if(show&&show!==next){
        const past=show['日付']<today;
        const jump=card(past?'前回の本番':'次の本番',event(show)?.['本番名']||'本番',date(show),admin?2:3,past?'last-show':'');
        jump.onclick=goShow;
      }
      PracticeMusic.openRequested();
    }
    workspace.append(home);
    let lastScroll=0;
    function navigate(index, restore=false) {
      const more=document.getElementById('more');
      if (more) more.open=false;
      if (!index && home.hidden) lastScroll=window.scrollY;
      home.hidden=Boolean(index);
      if(notice){
        if(index)origin.after(notice);
        else home.append(notice);
      }
      document.documentElement.classList.toggle('winter-at-home',!index);
      if (!index) {
        resume.hidden=teacher ? !workspace.classList.contains('teacher-dirty') : admin ? !workspace.matches('.save-needed') && !workspace.querySelector('.review-state .error') :
          !workspace.querySelector('#save-answers:enabled') && !document.querySelector('#parent-save-feedback.error');
        drawStatus(); drawFeed();
        heading.focus({preventScroll:true});
      } else if (!restore) {
        tabs.children[index-1]?.click();
      }
      sync();
      window.scrollTo(0,restore?lastScroll:0);
    }
    if (teacher) resume.textContent='未保存の回答があります。参加可否に戻る';
    resume.onclick=()=>teacher ? navigate(1) : navigate(-1,true);
    const svgNS='http://www.w3.org/2000/svg';
    [['ホーム','home'],...links,['楽譜','scores']].forEach(([label,icon],index)=>{
      const b=node('button');
      b.type='button';
      const svg=document.createElementNS(svgNS,'svg');
      svg.setAttribute('viewBox','0 0 24 24');
      svg.setAttribute('aria-hidden','true');
      const path=document.createElementNS(svgNS,'path');
      path.setAttribute('d',icons[icon]);
      svg.append(path);
      b.append(svg,node('span','',icon==='scores'&&!trial?'楽譜・音源':label));
      if(icon==='scores'){
        b.className='open-scores';
        if (!trial && admin) {
          musicOptions.textContent='設定';
          musicOptions.setAttribute('aria-label','楽譜の設定・見本');
          library.append(musicOptions);
        }
        PracticeMusic.bindDock(trial?menu:library,b);
        return;
      }else b.onclick=()=>navigate(index);
      menu.append(b);
    });
    const badge=node('span','missing-badge');
    badge.setAttribute('aria-hidden','true');
    menu.children[1].append(badge);
    function sync() {
      if (!workspace.hidden) {
        const count=sample.badgeCount();
        badge.hidden=!count;
        badge.textContent=String(count);
        menu.children[1].setAttribute('aria-label',links[0][0]+(count?' 未回答'+count+(admin?'家庭':'日'):''));
      }
      [...menu.children].forEach((b,i)=>{
        if (home.hidden ? i && i<=links.length && tabs.children[i-1]?.getAttribute('aria-pressed')==='true' : i===0) b.setAttribute('aria-current','page');
        else b.removeAttribute('aria-current');
      });
    }
    new MutationObserver(sync).observe(tabs,{childList:true,subtree:true,attributeFilter:['aria-pressed']});
    workspace.append(menu);
    document.documentElement.classList.add('winter-menu');
    if (params.get('view')==='monthly' && !ownFamily) navigate(admin?1:2);
    else if (teacher || (!ownFamily && (params.get('view')==='home' || (!params.has('view') && !params.has('back') && !params.has('person'))))) navigate(0); else sync();
  }
  window.WinterSample={trial,ownFamily,demoMonth,returnTab,stageView,loadBase,songBoard,fixedBoard,seed,addPractices,stageMap,month,mcLines,expandCaptions,household,person,view:params.get('view'),extraId,linkedShow,addShow};
  document.addEventListener('DOMContentLoaded',()=>{
    const notice=document.querySelector('.demo > summary, .preview-notice > summary');
    if (notice) notice.textContent=trial?'入力テスト · 架空名のみ · 端末内保存':'テスト設定（架空データ・端末内保存）';
    bottomMenu(location.pathname.endsWith('admin.html'));
  });
})();
