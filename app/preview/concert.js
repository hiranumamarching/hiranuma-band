'use strict';
// Standalone, fictitious rehearsal data. No imports, network, or production identifiers.
(() => {
  const params = new URLSearchParams(location.search);
  if (params.get('sample') !== 'winter') return;
  const month = '2026-12', id = 'WINTER-SHOW';
  const member = n => 'M' + String(n).padStart(3,'0');
  const mcLines = [
    {id:'WIN-T2', person:member(3), label:'ごあいさつ・1曲目の紹介', text:"みなさんこんにちは！平沼マーチングバンドです\n1曲目に演奏したのは【オーシャンゼリゼ】です\n曲の途中に別の曲がかくれていたのですが気づいた人はいますか？？\n実は・・・ダニーボーイという曲がかくれていました。\n楽しんでもらえましたか？"},
    {id:'WIN-T3', person:member(8), label:'ディズニーメドレーの紹介', text:"次はディズニーの色々な曲をメドレーで演奏します。\nアラジンやリトルマーメイド、イッツアスモールワールドなど、ディズニーの世界を\n楽しんでください"},
    {id:'WIN-T6', person:member(11), label:'クリスマスの曲を紹介', text:"今日はクリスマスコンサートなので、クリスマスソングを演奏します。\nきよしこの夜、ジングルベル 続けてお聞きください"},
    {id:'WIN-T9', person:member(6), label:'最後の曲とサンタの紹介', text:"最後の曲はあわてんぼうのサンタクロースです。\n曲名の通り慌てたサンタクロースが登場するかもしれません！注目しながらお聞きください"},
    {id:'WIN-T11', person:member(9), label:'終演のごあいさつ', text:"これで平沼マーチングバンドの演奏を終わります。この後もクリスマスコンサートをお楽しみください！\n最後まで聞いてくれてありがとうございました！"},
    {id:'WIN-T12', person:member(1), label:'アンコールの紹介', text:"アンコールありがとうございます。アンコール曲は横浜市歌です。この曲は私たちの住む横浜にゆかりのある親しまれてる曲です。\nとても親しまれている曲です。歌えるかたはぜひ歌いながらお聞きください"},
  ];
  const person=params.get('person')||'M001';
  const household = mcLines.some(c=>c.person===person) ? (Number(person.slice(1))-1)%10 : 0;
  // Only expand unchanged captions from the original winter demo. Never replace user edits.
  function expandCaptions(h) {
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
    h.admin('admin_publish_month',{monthId:month});
    return h;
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
  window.WinterSample={seed,stageMap,month,mcLines,expandCaptions,household,person,view:params.get('view')};
  document.addEventListener('DOMContentLoaded',()=>{
    const banner=document.createElement('div');
    banner.className='card';
    banner.textContent='冬の本番見本 ｜ 架空名・仮配置　';
    const admin=location.pathname.endsWith('admin.html');
    const link=document.createElement('a');
    link.href=(admin?'parent':'admin')+'.html?sample=winter&view=layout';
    link.textContent=admin?'個人カードを見る':'配置図を編集';
    banner.append(link);
    document.querySelector('main').prepend(banner);
    document.querySelectorAll('a[href]').forEach(a=>{
      if (/\/(admin|parent)\.html$/.test(a.pathname)) a.search='?sample=winter&view=layout';
    });
  });
})();
