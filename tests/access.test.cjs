const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {createHarness}=require('./gas-harness.cjs');
function start(){
 const h=createHarness();h.context.setupBandDatabase();
 const legacy=h.admin('admin_bootstrap').invites;
 const post=(action,args)=>h.post({action:'access_'+action,...args});
 const claim=code=>{
   const device='D.'+code.split('.')[0]+'.'+randomBytes(32).toString('hex');
   const r=post('claim',{code,device});assert.equal(r.ok,true,r.message);return device;
 };
 const prepare=()=>{
   h.context.prepareBandOwner();
   return JSON.parse(h.properties.get('BAND_OWNER_SETUP')).url.split('#join=')[1];
 };
 const code=prepare();
 assert(post('inspect',{code}).ok);
 assert(post('inspect',{code}).ok);
 assert(h.post({action:'admin_bootstrap',a:h.properties.get('ADMIN_TOKEN')}).ok);
 const a=claim(code);
 const issue=(role='k',who=legacy.households[0])=>{
   const r=post('issue',{a,role,label:who.name,subject:who.id});assert(r.ok,r.message);return r.data.code;
 };
 return {a,h,legacy,prepare,claim,code,post,issue};
}
test('切替の前後、旧3役の失効と管理者の再発行',()=>{
 const {a,h,legacy,prepare,claim,code,post}=start();
 assert.equal(post('inspect',{code}).ok,false);
 assert(!h.post({action:'admin_bootstrap',a:h.properties.get('ADMIN_TOKEN')}).ok);
 assert(!h.post({action:'teacher_bootstrap',t:legacy.teachers[0].token}).ok);
 assert(!h.post({action:'parent_bootstrap',k:legacy.households[0].token}).ok);
 const db=h.post({action:'admin_bootstrap',a}).data;
 assert(db.deviceAccess);assert(!JSON.stringify(db).includes(legacy.households[0].token));
 assert(!post('revoke',{a,id:'owner',state:'device'}).ok);
 const next=claim(prepare());
 assert(!post('status',{a}).ok);assert(post('status',{a:next}).ok);
});
test('招待を複数回開いても未使用、登録は1回、他端末や権限への影響なし',()=>{
 const {a,h,post,claim,issue,legacy}=start();
 const code=issue();
 assert(post('inspect',{code}).ok && post('inspect',{code}).ok);
 assert(!post('claim',{code,device:'D.'+code}).ok);
 const k=claim(code);
 assert(!post('claim',{code,device:k}).ok);
 assert(!post('inspect',{code}).ok);
 assert(!post('status',{a:k}).ok && !post('list',{k}).ok);
 assert(!post('issue',{k,role:'a'}).ok);
 const second=claim(issue());
 const t=claim(issue('t',legacy.teachers[0]));
 const admin=claim(issue('a',{name:'担当'}));
 assert(!post('issue',{a:admin,role:'a',label:'別の担当'}).ok);
 assert(!h.post({action:'admin_bootstrap',t}).ok);
 assert(!h.post({action:'teacher_bootstrap',k}).ok);
 assert(h.post({action:'teacher_bootstrap',t}).ok);
 assert(h.post({action:'parent_bootstrap',k}).ok);
 assert(!JSON.stringify(post('list',{a})).includes(k));
 assert(!post('revoke',{a,id:k.split('.')[1],state:'invite'}).ok);
 assert(post('revoke',{a,id:k.split('.')[1],state:'device'}).ok);
 assert(!post('status',{k}).ok);assert(post('status',{k:second}).ok);
 assert.equal(h.post({action:'parent_bootstrap',k:second}).data.household.家庭ID,legacy.households[0].id);
});
test('期限、招待取消、退会、権限混在の拒否',()=>{
 const {h,a,issue,claim,post}=start();
 const code=issue(),id=code.split('.')[0],key='BAND_DEVICE_'+id;
 const item=JSON.parse(h.properties.get(key));item.expires=Date.now()-1;h.properties.set(key,JSON.stringify(item));
 assert(!post('inspect',{code}).ok);
 assert(!post('claim',{code,device:'D.'+id+'.'+'1'.repeat(64)}).ok);
 const other=issue();assert(post('revoke',{a,id:other.split('.')[0],state:'invite'}).ok);
 assert(!post('inspect',{code:other}).ok);
 const k=claim(issue());assert(!post('status',{k,a}).ok);
 h.context.appendObjects_('m_households',[{...h.context.readTable_('m_households')[0],在籍:false}]);
 assert(!post('status',{k}).ok);
});
