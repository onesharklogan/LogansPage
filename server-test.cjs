'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const pause=require('node:timers/promises').setTimeout;
const {WebSocket}=require('ws');
const {createGameServer}=require('./server.cjs');
const P=require('./public/profile.js');

function waitUntil(fn,timeout=3500){
 const until=Date.now()+timeout;
 return new Promise((resolve,reject)=>{
  const poll=()=>{const v=fn();if(v){resolve(v);return;}if(Date.now()>until){reject(new Error('Timed out waiting for expected packet'));return;}setTimeout(poll,10);};
  poll();
 });
}
async function fixture(t,options={}){
 const errors=[];
 const app=createGameServer({...options,onError:e=>errors.push(e)});
 app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
 const host='127.0.0.1:'+app.server.address().port,origin='http://'+host;
 t.after(async()=>{await app.close();assert.deepEqual(errors,[]);});
 async function dock(name,token){
  const ws=new WebSocket('ws://'+host+'/ws',{origin});
  const inbox=[];
  ws.on('message',s=>inbox.push(JSON.parse(s)));
  await once(ws,'open');
  function send(type,fields={}){ws.send(JSON.stringify({type,...fields}));}
  function expect(type,predicate=()=>true,min=0){return waitUntil(()=>inbox.find((x,i)=>i>=min&&x.type===type&&predicate(x)));}
  send('hello',{name,token});
  const welcome=await expect('welcome');
  return {ws,inbox,send,expect,...welcome};
 }
 return {origin,host,dock};
}
test('same-origin transport, input validation, party cap and authoritative hunt',async t=>{
 const {origin,host,dock}=await fixture(t);
 assert.deepEqual(await (await fetch(origin+'/healthz')).json(),{ok:true});
 assert.equal((await fetch(origin+'/server.cjs')).status,404);
 assert.equal((await fetch(origin+'/hunt-engine.js',{method:'HEAD'})).status,200);
 await new Promise((res,rej)=>{
  const foreign=new WebSocket('ws://'+host+'/ws',{origin:'https://another.invalid'});
  foreign.on('unexpected-response',(_,r)=>{assert.equal(r.statusCode,403);r.resume();foreign.terminate();res();});
  foreign.on('open',()=>{foreign.terminate();rej(Error('Foreign origin accepted'));});
  foreign.on('error',()=>{});
 });
 const a=await dock('Ash'),b=await dock('Witch'),c=await dock('Scout'),d=await dock('Beetle'),e=await dock('Stranger');
 a.send('move',{x:5,y:.2});await a.expect('error',x=>/coordinates/.test(x.message));
 const at=(await b.expect('town',x=>x.players.some(p=>p.id===a.id))).players.find(x=>x.id===a.id).sprite;
 const moveIndex=b.inbox.length;a.send('move',{x:.15,y:.78});
 await waitUntil(()=>b.inbox.slice(moveIndex).find(x=>x.type==='walk'&&x.at.some(([sprite,px,py])=>sprite===at&&px===150&&py===780)||x.type==='town'&&x.players.some(p=>p.id===a.id&&p.x===.15&&p.y===.78)));
 a.send('gear',{gear:{chest:'moon'}});await a.expect('error',x=>/gear/.test(x.message));
 const look={crown:'briar',chest:'bell',mantle:'bell'};
 a.send('gear',{gear:look});await a.expect('error',x=>/earned piece/.test(x.message));
 a.send('forge',{set:'briar',slot:'crown'});await a.expect('error',x=>/Walk to the blacksmith/.test(x.message));
 a.send('move',{x:P.SMITH.x,y:P.SMITH.y});
 a.send('forge',{set:'briar',slot:'crown'});await a.expect('error',x=>/need the listed materials/.test(x.message));
 a.send('post',{boss:'bad'});await a.expect('error',x=>/Unknown hunt/.test(x.message));
 a.send('post',{boss:'briar'});
 const {party}=await a.expect('party',x=>x.party?.boss==='briar');
 assert.match(party.code,/^[\dA-F]{6}$/);
 await b.expect('town',x=>x.parties.some(p=>p.code===party.code&&p.count===1));
 for(const [i,x] of [b,c,d].entries()){
  x.send('join',{code:party.code.toLowerCase()});
  await a.expect('party',r=>r.party?.players.length===i+2);
 }
 assert.equal((await a.expect('party',x=>x.party?.players.length===4)).party.host,a.id);
 e.send('join',{code:party.code});await e.expect('error',x=>/party is full/.test(x.message));
 b.send('start');await b.expect('error',x=>/Only the host/.test(x.message));
 a.send('start');
 let state=(await a.expect('hunt')).state;
 assert.equal((await d.expect('hunt')).state.id,state.id);
 assert.equal(state.players.length,4);
 const self=state.players.find(p=>p.id===a.id);
 assert.deepEqual(self.gear,{});
 // Cosmetic publication cannot make the gear affect authoritative stats.
 assert.equal(self.gems,state.players.find(p=>p.id===b.id).gems);
 assert.equal(self.maxHp,state.players.find(p=>p.id===b.id).maxHp);
 await e.expect('town',x=>!x.parties.some(p=>p.code===party.code)&&!x.players.some(p=>p.id===a.id));
 const guest=state.actorId===a.id?b:a,owner=[a,b,c,d].find(x=>x.id===state.actorId);
 guest.send('act',{skill:'brace',actorId:state.actorId});await guest.expect('error',x=>/not your command/i.test(x.message));
 const n=a.inbox.length;owner.send('act',{skill:'brace'});
 const after=(await a.expect('hunt',x=>x.state.id===state.id&&x.state.turn>state.turn,n)).state;
 assert.ok(after.turn>state.turn);
 a.send('return');await a.expect('error',x=>/after the hunt/.test(x.message));
 assert.ok(!e.inbox.some(p=>p.type==='hunt'));
});
test('reconnect keeps stable identity and private hunt state',async t=>{
 const {dock}=await fixture(t,{graceMs:700,autoBraceMs:400});
 const a=await dock('Ash'),b=await dock('Witch');
 a.send('post',{boss:'bell'});
 const {party}=await a.expect('party',m=>m.party?.boss==='bell');
 b.send('join',{code:party.code});await a.expect('party',x=>x.party?.players.length===2);
 a.send('start');const state=(await a.expect('hunt')).state;
 const endWait=once(a.ws,'close');a.ws.close();await endWait;
 const resumed=await dock('Different name',a.token);
 assert.equal(resumed.id,a.id);
 const view=(await resumed.expect('hunt')).state;
 assert.equal(view.id,state.id);assert.equal(view.turn,state.turn);
 assert.equal(view.players.find(x=>x.id===a.id).name,'Ash');
});
test('disconnected active teammate is auto-braced and never blocks other hunters indefinitely',async t=>{
 const {dock}=await fixture(t,{graceMs:350,autoBraceMs:60});
 const a=await dock('Ash'),b=await dock('Witch');
 a.send('post',{boss:'briar'});
 const {party}=await a.expect('party',m=>m.party?.boss==='briar');
 b.send('join',{code:party.code});await a.expect('party',x=>x.party?.players.length===2);
 a.send('start');const state=(await a.expect('hunt')).state;
 const disconnected=state.actorId===a.id?a:b, remaining=disconnected===a?b:a;
 const endWait=once(disconnected.ws,'close');disconnected.ws.close();await endWait;
 const update=(await remaining.expect('hunt',x=>x.state.turn>state.turn)).state;
 assert.ok(update.turn>state.turn);
 await remaining.expect('party',x=>x.party?.players.length===1);
 const resumed=await dock(disconnected===a?'Ash':'Witch',disconnected.token);
 assert.equal(resumed.id,disconnected.id);
 assert.equal((await resumed.expect('party')).party,null);
});

test('winning hunt produces server-earned drops; result survives reconnect and cannot be replayed',async t=>{
 const {dock}=await fixture(t,{graceMs:3000});
 const a=await dock('Ash'), b=await dock('Witch');
 a.send('post',{boss:'briar'});
 const {party}=await a.expect('party',m=>m.party?.boss==='briar');
 b.send('join',{code:party.code});
 await a.expect('party',x=>x.party?.players.length===2);
 a.send('start');
 let state=(await a.expect('hunt')).state;
 for(let i=0;i<45&&!state.outcome;i++){
  const hunter=state.players.find(p=>p.id===state.actorId);
  const client=hunter.id===a.id?a:b, start=a.inbox.length;
  const eta=state.intent.eta,threat=state.intent.area||state.intent.targetId===hunter.id;
  const gear=state.parts.find(p=>p.id==='plate'&&!p.broken);
  const skill=eta<2&&threat?(state.intent.area?'brace':'step'):hunter.gems>=2&&eta>=4&&gear?'heavy':'quick';
  client.send('act',{skill,part:skill==='heavy'||skill==='quick'?gear?.id:undefined});
  state=(await a.expect('hunt',s=>s.state.id===state.id,start)).state;
 }
 assert.equal(state.outcome,'win');
 const drop=state.players.find(x=>x.id===a.id).rewards;
 const earned=(await a.expect('profile',x=>x.profile.wins.briar===1)).profile;
 assert.equal(earned.bag['briar-hide'],drop.find(x=>x.id==='briar-hide').qty);
 assert.ok(drop.length&&drop.some(x=>x.id==='briar-hide'&&x.qty>=2));
 assert.equal(earned.bag['briar-soul'],5);assert.equal(drop.find(x=>x.id==='briar-soul').source,'soul');
 assert.equal(earned.bag.coins,50+15*state.parts.filter(x=>x.broken).length);
 const close=once(a.ws,'close');a.ws.close();await close;
 const resumed=await dock('Ash',a.token);
 const after=(await resumed.expect('hunt')).state;
 assert.equal(after.id,state.id);
 assert.deepEqual(after.players.find(x=>x.id===resumed.id).rewards,drop);
 assert.deepEqual((await resumed.expect('profile')).profile,earned);
 resumed.send('return');await resumed.expect('party',x=>x.party===null);
 resumed.send('act',{skill:'quick'});await resumed.expect('error',x=>/no active hunt/.test(x.message));
 b.send('return');await b.expect('party',x=>x.party===null);
});
test('online solo, optional AI, repeat salvage, forge, equip and real full-set bonus',async t=>{
 const {dock}=await fixture(t);
 const a=await dock('Forge Hunter');
 for(let run=0;run<6;run++){
  const n=a.inbox.length;a.send('solo',{boss:'briar',buddy:run%2===1});
  let state=(await a.expect('hunt',x=>x.state?.boss==='briar',n)).state;
  assert.equal(state.players.length,run%2+1);
  for(let i=0;i<65&&!state.outcome;i++){
   const actor=state.players.find(p=>p.id===state.actorId), eta=state.intent.eta;
   const q=state.parts.find(x=>!x.broken), part=q?.id||'body', target=state.intent.area||state.intent.targetId===actor.id;
   const skill=eta<2&&target?(state.intent.area?'brace':'step'):actor.gems>=2&&eta>=4&&(q||state.intent.steeled)?'heavy':actor.gems>=3&&eta===3&&q&&!actor.pulseUsed?'pulse':'quick';
   await pause(30);const count=a.inbox.length;a.send('act',{skill,part});
   state=(await a.expect('hunt',x=>x.state.id===state.id,count)).state;
  }
  assert.equal(state.outcome,'win');assert.ok(state.parts.every(x=>x.broken));
  await a.expect('profile',x=>x.profile.wins.briar===run+1);
  a.send('return');await a.expect('party',x=>x.party===null,a.inbox.length-1);
 }
 const before=(await a.expect('profile',x=>x.profile.wins.briar===6)).profile;
 assert.equal(before.bag['briar-soul'],30);assert.equal(before.bag.coins,480);
 let seen=a.inbox.length;
 a.send('forge',{set:'briar',slot:'chest'});
 await a.expect('error',x=>/Walk to the blacksmith/.test(x.message),seen);
 assert.ok(!a.inbox.slice(seen).some(x=>x.type==='profile'&&x.profile.owned['briar:chest']));
 a.send('move',{x:P.SMITH.x,y:P.SMITH.y});
 for(const [i,slot] of ['chest','mantle','crown'].entries()){
  seen=a.inbox.length;a.send('forge',{set:'briar',slot});
  const {profile}=await a.expect('profile',x=>x.profile.owned['briar:'+slot],seen);
  assert.deepEqual(profile.gear,{});assert.equal(profile.bag['briar-soul']||0,30-10*(i+1));assert.equal(profile.bag.coins,480-100*(i+1));
 }
 a.send('move',{x:.2,y:.55});
 for(const slot of ['chest','mantle','crown']){
  seen=a.inbox.length;a.send('equip',{set:'briar',slot});
  await a.expect('profile',x=>x.profile.gear[slot]==='briar',seen);
 }
 const count=a.inbox.length;a.send('solo',{boss:'bell'});
 const state=(await a.expect('hunt',x=>x.state?.boss==='bell',count)).state;
 assert.equal(state.players[0].maxHp,138);assert.equal(state.players[0].bonus,'briar');
});
test('local online forge materials survive an actual server restart using a private hashed-key save',async t=>{
 const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const crypto=require('node:crypto');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'emberwatch-save-test-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const errors=[];let app,host;
 async function start(){app=createGameServer({saveDir:dir,onError:e=>errors.push(e),onStoreError:e=>errors.push(e)});app.server.listen(0,'127.0.0.1');await once(app.server,'listening');host='127.0.0.1:'+app.server.address().port;}
 async function connect(token){
  const inbox=[],ws=new WebSocket('ws://'+host+'/ws',{origin:'http://'+host});
  ws.on('message',b=>inbox.push(JSON.parse(b)));await once(ws,'open');
  const send=(type,fields={})=>ws.send(JSON.stringify({type,...fields}));
  const expect=(type,p=()=>true,n=0)=>waitUntil(()=>inbox.find((x,i)=>i>=n&&x.type===type&&p(x)));
  send('hello',{name:'Lantern Scout',token});return {ws,send,expect,inbox,...await expect('welcome')};
 }
 try{
  await start();const a=await connect();a.send('solo',{boss:'bell',buddy:true});let state=(await a.expect('hunt')).state;
  for(let i=0;i<60&&!state.outcome;i++){
   const actor=state.players.find(x=>x.id===a.id), eta=state.intent.eta, q=state.parts.find(x=>!x.broken), marked=state.intent.area||state.intent.targetId===actor.id;
   const move=eta<2&&marked?(state.intent.area?'brace':'step'):actor.gems>=2&&eta>=4&&(q||state.intent.steeled)?'heavy':actor.gems>=3&&eta===3&&q&&!actor.pulseUsed?'pulse':'quick';
   const n=a.inbox.length;a.send('act',{skill:move,part:q?.id||'body'});state=(await a.expect('hunt',()=>true,n)).state;
  }
  assert.equal(state.outcome,'win');
  const before=(await a.expect('profile',x=>x.profile.wins.bell===1)).profile;
  const key=crypto.createHash('sha256').update(a.token).digest('hex')+'.json';
  assert.deepEqual(fs.readdirSync(dir),[key]);
  assert.ok(!fs.readFileSync(path.join(dir,key),'utf8').includes(a.token));
  const res=await fetch('http://'+host+'/'+key);assert.equal(res.status,404);
  await app.close();await start();
  const a2=await connect(a.token);assert.equal(a2.id,a.id);
  assert.deepEqual((await a2.expect('profile')).profile,before);
  assert.equal((await a2.expect('party')).party,null);
  assert.deepEqual(errors,[]);
 }finally{if(app?.server.listening)await app.close();}
});



test('real-time pit scopes movement to its party and resumes the same arena on reconnect',async t=>{
 const {dock}=await fixture(t,{graceMs:2200});
 const a=await dock('Guest A'),b=await dock('Guest B'),c=await dock('In Town');
 a.send('rename',{name:'Ash Scout'});
 assert.equal((await a.expect('renamed')).name,'Ash Scout');await c.expect('town',m=>m.players.some(x=>x.name==='Ash Scout'));
 a.send('post',{boss:'crow'});
 const {party}=await a.expect('party',m=>m.party?.boss==='crow');
 b.send('join',{code:party.code});await a.expect('party',m=>m.party?.players.length===2);
 a.send('start');await a.expect('error',m=>/requires the fighting pit/.test(m.message));
 const c0=c.inbox.length;a.send('start',{roam:true});
 const {pit}=await a.expect('pit',m=>m.pit?.boss==='crow');
 await b.expect('pit',m=>m.pit?.players.length===2);
 assert.equal(pit.host,a.id);assert.equal(pit.buddy,false);assert.equal(pit.quarry,null);
 assert.ok(pit.enemies.length>0);
 const aSpawn=pit.players.find(x=>x.id===a.id).x;
 await c.expect('town',m=>!m.players.some(x=>x.id===a.id||x.id===b.id)&&!m.parties.some(x=>x.code===party.code),c0);
 c.send('join',{code:party.code});await c.expect('error',m=>/no longer open/.test(m.message));
 a.send('forge',{set:'crow',slot:'chest'});await a.expect('error',m=>/Gear can only be changed in town/.test(m.message));
 a.send('rename',{name:'Wrong Phase'});await a.expect('error',m=>/name in TOWN/.test(m.message));
 a.send('dash',{dx:5,dy:0});await a.expect('error',m=>/valid dash/.test(m.message));
 a.send('swing',{target:'wrong format'});await a.expect('error',m=>/valid target/.test(m.message));
 const at=b.inbox.length;a.send('move',{x:.54,y:.8});
 const moved=await b.expect('pit',m=>m.pit?.players.find(x=>x.id===a.id)?.x>aSpawn+.035,at);
 assert.equal(moved.pit.id,pit.id);
 const actorX=moved.pit.players.find(x=>x.id===a.id).x,dashAt=b.inbox.length;a.send('dash',{dx:1,dy:0});
 await b.expect('pit',m=>m.pit?.players.find(x=>x.id===a.id)?.x>actorX+.075,dashAt);
 a.send('swing',{target:pit.enemies[0].id});
 assert.ok(!c.inbox.slice(c0).some(m=>m.type==='pit'||m.type==='walk'&&m.at.some(x=>x[0]===pit.players[0].sprite)));
 const close=once(a.ws,'close');a.ws.close();await close;
 const a2=await dock('New Name',a.token);
 const saved=(await a2.expect('pit',m=>m.pit?.players.length===2)).pit;
 assert.equal(saved.id,pit.id);assert.equal(saved.players.find(x=>x.id===a.id).name,'Ash Scout');
 assert.equal(a2.name,'Ash Scout');
 const i=a2.inbox.length;a2.send('return');
 await a2.expect('pit',x=>x.pit===null,i);await a2.expect('town',x=>x.players.some(p=>p.id===a.id&&p.x===.44),i);
 await b.expect('pit',m=>m.pit?.players?.length===1&&m.pit.host===b.id);
 assert.ok(!c.inbox.some(m=>m.type==='hunt'||m.type==='pit'));
});

test('solo real-time Crow pit starts with flock, can add Moth, and returns to TOWN',async t=>{
 const {dock}=await fixture(t);const a=await dock('Solo Scout');
 a.send('solo',{boss:'crow',buddy:true});await a.expect('error',m=>/Unknown hunt/.test(m.message));
 a.send('solo',{boss:'crow',buddy:true,roam:true});
 const {pit}=await a.expect('pit',x=>x.pit?.boss==='crow');
 assert.equal(pit.buddy,true);assert.equal(pit.quarry,null);assert.ok(pit.enemies.length>0);
 assert.ok(pit.players.some(x=>x.buddy));
 assert.ok(!a.inbox.some(x=>x.type==='hunt'));
 const n=a.inbox.length;a.send('return');await a.expect('pit',x=>x.pit===null,n);
 await a.expect('town',x=>x.players.some(p=>p.id===a.id&&p.x===.44),n);
});


test('server credits a terminal realtime receipt once; duplicate input and reconnect cannot pay again',async t=>{
 const fake={
  create({boss,players,id}){return {boss,id,outcome:null,players:players.map(p=>({...p,hp:40,rewards:[]})),parts:[],quarry:{hp:1}};},
  snapshot(s){return structuredClone(s);},
  step(s){return s;},
  command(s,id,m){
   if(m.type!=='swing'||s.outcome)return false;
   s.outcome='win';s.quarry.hp=0;s.parts=[{material:'crow-crown',broken:true}];
   for(const h of s.players)h.rewards=[{id:'crow-plume',qty:2},{id:'crow-crown',qty:1}];
   return true;
  }
 };
 const {dock}=await fixture(t,{pitEngine:fake});const a=await dock('Rook Scout');
 a.send('solo',{boss:'crow',roam:true});
 const {pit}=await a.expect('pit',x=>x.pit?.boss==='crow');
 a.send('swing');a.send('swing');
 const paid=(await a.expect('profile',x=>x.profile.wins.crow===1)).profile;
 assert.equal(paid.bag['crow-soul'],5);assert.equal(paid.bag.coins,65);
 const ending=(await a.expect('pit',x=>x.pit?.outcome==='win')).pit;
 assert.equal(ending.id,pit.id);assert.equal(ending.players[0].rewards.find(x=>x.id==='crow-soul').source,'soul');
 const close=once(a.ws,'close');a.ws.close();await close;
 const a2=await dock('Rook Scout',a.token);
 const p=(await a2.expect('profile')).profile;assert.deepEqual(p,paid);
 await a2.expect('pit',x=>x.pit?.outcome==='win');
 a2.send('swing');await a2.expect('error',x=>/no active fighting pit/.test(x.message));
 a2.send('return');await a2.expect('pit',x=>x.pit===null);
 assert.ok(!a2.inbox.some(x=>x.type==='profile'&&x.profile.wins.crow>1));
});
