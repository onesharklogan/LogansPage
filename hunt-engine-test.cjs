const {test}=require('node:test');
const assert=require('node:assert/strict');
const H=require('./public/hunt-engine.js');
const hero=(id,name=id,gear={})=>({id,name,gear});
function move(s,plan='read'){
 const p=s.players.find(p=>p.id===s.actorId), eta=s.intent.at-s.time;
 const q=s.parts.find(x=>!x.broken), target=q?.id||'body';
 if(plan==='brace')return {skill:'brace'};
 if(plan==='spam')return {skill:'quick',part:'body'};
 const marked=s.intent.area||s.intent.targetId===p.id;
 if(eta<2&&marked)return {skill:s.intent.area?'brace':'step'};
 if(p.gems>=2&&eta>=4&&(q||s.intent.steeled))return {skill:'heavy',part:target};
 if(p.gems>=3&&q&&eta===3&&!p.pulseUsed)return {skill:'pulse'};
 return {skill:'quick',part:target};
}
function play(boss,players,seed,plan){
 const s=H.createHunt({boss,players,seed});let n=0;
 for(;n<100&&!s.outcome;n++){
  const actor=s.actorId, m=move(s,plan), r=H.act(s,actor,m);
  assert.equal(r.ok,true,JSON.stringify({r,m,actor,view:H.snapshot(s)}));
 }
 assert.ok(s.outcome,JSON.stringify(H.snapshot(s)));
 return s;
}
test('two bosses, solo, AI buddy and co-op: readable strategy earns both assured break rewards',()=>{
 for(const boss of ['briar','bell'])for(const party of [
  [hero('a')],
  [hero('a'),{...hero('helper','AI Buddy'),buddy:true}],
  [hero('a'),hero('b')],
  [hero('a'),hero('b'),hero('c'),hero('d')]
 ]){
  const s=play(boss,party,123);assert.equal(s.outcome,'win',JSON.stringify(s));
  assert.ok(s.parts.every(p=>p.broken),JSON.stringify(s.parts));
  for(const p of s.players.filter(x=>!x.buddy)){
   const items=Object.fromEntries(p.rewards.map(x=>[x.id,x.qty]));
   assert.ok(items[H.BOSSES[boss].common]>=2);
   for(const q of s.parts)assert.equal(items[q.material],1);
  }
  assert.ok(s.players.filter(x=>x.buddy).every(x=>!x.rewards.length));
 }
});
test('reject invalid or stale commands, snapshot is detached and no repeated rewards after victory',()=>{
 const s=H.createHunt({boss:'briar',players:[hero('one'),hero('two')],seed:2});
 assert.equal(H.act(s,'two',{skill:'quick',part:'body'}).ok,false);
 const before=H.snapshot(s);assert.equal(H.act(s,'one',{skill:'heavy',part:'wings'}).ok,false);
 assert.deepEqual(H.snapshot(s),before);before.parts[0].hp=0;assert.notEqual(s.parts[0].hp,0);
 const w=play('briar',[hero('one')],2), loot=H.snapshot(w);
 assert.equal(H.act(w,'one',{skill:'quick',part:'body'}).ok,false);
 assert.deepEqual(H.snapshot(w),loot);
});
test('one instant pulse can delay a steeled cast without surrendering actor',()=>{
 const s=H.createHunt({boss:'bell',players:[hero('a')],seed:2});
 s.intent.steeled=true;const t=s.intent.at;
 assert.equal(H.act(s,'a',{skill:'pulse'}).ok,true);
 assert.equal(s.actorId,'a');assert.equal(s.intent.at,t+3);
 assert.equal(H.act(s,'a',{skill:'pulse'}).ok,false);
});
test('an unprepared hunter can lose, and seed controls fight and salvage',()=>{
 const fallen=play('bell',[hero('a')],777,'brace');assert.equal(fallen.outcome,'lose');assert.deepEqual(fallen.players[0].rewards,[]);
 const a=play('briar',[hero('a'),hero('b')],31337),b=play('briar',[hero('a'),hero('b')],31337);
 assert.deepEqual(H.snapshot(a),H.snapshot(b));
});
test('simultaneous breaks retarget subsequent impacts to body without double-grant',()=>{
 const s=H.createHunt({boss:'bell',players:[hero('a'),hero('b')],seed:0});
 s.parts[0].hp=2;assert.ok(H.act(s,'a',{skill:'heavy',part:'crest'}).ok);
 assert.ok(H.act(s,'b',{skill:'heavy',part:'crest'}).ok);
 assert.equal(s.parts[0].broken,true);
 assert.equal(s.players.reduce((n,p)=>n+p.stats.breaks,0),1);
});
test('full sets materially change the measured timing or survival mechanic',()=>{
 const full=set=>({mantle:set,chest:set,crown:set});
 const base=H.createHunt({boss:'briar',players:[hero('a')],seed:40});
 const briar=H.createHunt({boss:'briar',players:[hero('a','A',full('briar'))],seed:40});
 const bell=H.createHunt({boss:'briar',players:[hero('a','A',full('bell'))],seed:40});
 assert.equal(briar.players[0].maxHp,base.players[0].maxHp+26);
 assert.equal(H.preview(bell,'heavy','crown').beats,H.preview(base,'heavy','crown').beats-1);
 assert.equal(H.preview(bell,'heavy','crown').damage,H.preview(base,'heavy','crown').damage+10);
});

test('expired disconnect drops active hunter without freezing anyone else',()=>{
 const s=H.createHunt({boss:'bell',players:[hero('a'),hero('b')],seed:14});
 assert.equal(s.actorId,'a');assert.equal(H.removePlayer(s,'a'),true);
 assert.equal(s.actorId,'b');assert.equal(s.outcome,null);assert.deepEqual(s.players.map(p=>p.id),['b']);
 assert.equal(H.removePlayer(s,'b'),true);assert.equal(s.outcome,'lose');
 assert.equal(H.removePlayer(s,'b'),false);assert.equal(Number.isFinite(H.snapshot(s).round),true);
});
test('boss plan matters: solo Briarback defeats body attack spam; both maps reward reading the cast',()=>{
 const s=play('briar',[hero('a')],50,'spam');
 assert.equal(s.outcome,'lose');assert.ok(s.parts.every(x=>!x.broken));
 const t=play('bell',[hero('a')],50,'spam');
 const smart=play('bell',[hero('a')],50,'read');
 assert.ok(t.parts.every(x=>!x.broken));assert.equal(smart.outcome,'win');
 assert.ok(smart.players[0].hp>t.players[0].hp);assert.ok(smart.players[0].rewards.length>t.players[0].rewards.length);
});
test('offered commands never mutate on inherited names or on visibly broken parts',()=>{
 const s=H.createHunt({boss:'briar',players:[hero('a')],seed:2});
 const old=H.snapshot(s);assert.equal(H.act(s,'a',{skill:'constructor'}).ok,false);assert.deepEqual(H.snapshot(s),old);
 s.parts[0].broken=true;s.parts[0].hp=0;const before=H.snapshot(s);
 assert.equal(H.preview(s,'quick','crown').available,false);
 assert.equal(H.act(s,'a',{skill:'quick',part:'crown'}).ok,false);assert.deepEqual(H.snapshot(s),before);
});
test('Moth prioritizes tracked part, and does not take a finishing blow that would leave it intact',()=>{
 const players=[hero('a'),{...hero('m','Moth'),buddy:true}];
 const f=H.createHunt({boss:'briar',players,seed:180,focusPart:'plate'});
 assert.equal(f.focusPart,'plate');
 assert.equal(H.act(f,'a',{skill:'brace'}).ok,true);
 assert.ok(f.log.some(s=>s.includes('Moth uses')&&s.includes('Barkplate')));
 const tiny=H.createHunt({boss:'briar',players,seed:180,focusPart:'plate'});
 tiny.bossHp=1;
 assert.equal(H.act(tiny,'a',{skill:'brace'}).ok,true);
 assert.equal(tiny.outcome,null);
 assert.ok(tiny.log.some(s=>s.includes('Moth readies Brace')));
 assert.equal(H.createHunt({boss:'bell',players,seed:4,focusPart:'missing'}).focusPart,null);
});
